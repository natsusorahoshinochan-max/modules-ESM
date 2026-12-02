"""Read the single ordered input-source representation shared by project and scheduler."""
from .application import HostError


SOURCE_FIELDS = {
    "package": {"kind", "id"},
    "output": {"kind", "node", "port"},
    "boundary": {"kind", "port"},
}


def named(value):
    return isinstance(value, str) and bool(value)


def flow_nodes(flow):
    if not isinstance(flow, dict) or set(flow) != {"nodes"} or not isinstance(flow["nodes"], list):
        raise HostError("A flow must contain a list of nodes")
    nodes = {}
    for node in flow["nodes"]:
        if not isinstance(node, dict) or not named(node.get("id")) or node["id"] in nodes:
            raise HostError("Flow nodes require unique, nonempty IDs")
        if not named(node.get("type")) or "inputs" in node or not isinstance(node.get("sources"), dict):
            raise HostError(f"Node {node['id']} requires a type and an input source mapping")
        for port, sources in node["sources"].items():
            if not named(port) or not isinstance(sources, list):
                raise HostError(f"Input {node['id']}.{port} must contain an ordered source list")
            seen = set()
            for source in sources:
                if not isinstance(source, dict) or not named(source.get("kind")):
                    raise HostError(f"Invalid source for {node['id']}.{port}")
                if set(source) != SOURCE_FIELDS.get(source["kind"]) or not all(named(value) for value in source.values()):
                    raise HostError(f"Invalid {source['kind']} source for {node['id']}.{port}")
                identity = frozenset(source.items())
                if identity in seen:
                    raise HostError(f"Duplicate source for {node['id']}.{port}: {source}")
                seen.add(identity)
        nodes[node["id"]] = node
    return nodes


SCOPE_TYPES = frozenset(('host.map', 'host.repeat'))


def walk_nodes(flow):
    """Visit every node, including incomplete but structurally valid drafts."""
    for node in flow_nodes(flow).values():
        yield node
        if node['type'] in SCOPE_TYPES:
            scope = node.get('scope')
            if not isinstance(scope, dict) or 'input_bindings' in scope:
                raise HostError('A scope requires a body with input sources on its child nodes')
            yield from walk_nodes(scope.get('body'))


def dependencies(nodes):
    return {identifier: {
        source["node"]
        for sources in node["sources"].values()
        for source in sources
        if source["kind"] == "output"
    } for identifier, node in nodes.items()}


def ordered_nodes(upstream, members):
    """Stable graph order within one component or continuation."""
    remaining = dict.fromkeys(members)
    ordered = []
    while remaining:
        ready = [identifier for identifier in remaining if not any(parent in remaining for parent in upstream[identifier])]
        if not ready:
            raise HostError("Flow contains a connection cycle")
        for identifier in ready:
            del remaining[identifier]
        ordered.extend(ready)
    return ordered


def package_references(flow):
    """Yield fixed package references throughout the flow so copy can remap them in place."""
    for node in walk_nodes(flow):
        if node.get("document") is not None:
            if not named(node["document"]):
                raise HostError("Editor document must be a package ID")
            yield node, "document"
        for sources in node["sources"].values():
            for source in sources:
                if source["kind"] == "package":
                    yield source, "id"


def resolve_inputs(node, ports, run_nodes, identifiers, boundary):
    inputs = {port: [] for port in ports}
    for port, sources in node["sources"].items():
        packages = inputs.setdefault(port, [])
        for source in sources:
            if source["kind"] == "package":
                packages.append(source["id"])
            elif source["kind"] == "output":
                producer = run_nodes[identifiers[source["node"]]]
                packages.extend(producer["outputs"][source["port"]])
            else:
                packages.extend(boundary[source["port"]])
    return inputs
