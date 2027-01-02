import { convertJson } from 'paper/legacy'
import type { File, Node } from './file.ts'
import type { DefinitionJson } from './library.ts'

type OldNode = [content: object, children: OldNode[]]

type OldFile = {
  version?: number
  layers: OldNode[] | number[]
  definitions?: [key: string, content: object][]
  // The first files held the items as records:
  nodes?: { key: number; content: string; children: number[] }[]
}

// Converts files of before version 4, which hold the JSON of prereleases of
// Paper.js. They keep their version, as the JSON of what loads from them can
// still differ from theirs.
export function convertFile(file: OldFile): File {
  const { nodes, layers, definitions = [] } = file
  const items = nodes
    ? getRecordNodes(nodes, layers as number[])
    : (layers as OldNode[])
  const convertNode = ([content, children]: OldNode): Node => [
    convertJson(content),
    children.map(convertNode)
  ]
  return {
    ...file,
    definitions: definitions.map(([key, content]) => [
      key,
      convertDefinition(content)
    ]),
    layers: items.map(convertNode)
  }
}

// These held the definition next to the gradients that it uses, where
// Paper.js exports it as the last one of them:
function convertDefinition(content: object): DefinitionJson {
  const json = convertJson(content) as {
    $definitions?: object[]
    $root?: object
  }
  const { $definitions = [], $root = json } = json
  return {
    $definitions: [...$definitions, $root],
    $root: { $: $definitions.length }
  }
}

function getRecordNodes(
  nodes: NonNullable<OldFile['nodes']>,
  layers: number[]
): OldNode[] {
  const records = new Map(nodes.map(node => [node.key, node]))
  const getNode = (key: number): OldNode => {
    const { content, children } = records.get(key)!
    return [JSON.parse(content), children.map(getNode)]
  }
  return layers.map(getNode)
}
