// A tool: click to place a line of text, which it asks for.

function onActivate() {
  tool.cursor = 'text'
}

async function onMouseDown(event) {
  var values = await Dialog.prompt('Text', {
    content: { type: 'string', label: 'Text', value: '' },
    fontSize: { type: 'number', label: 'Size', value: 24, min: 1 }
  })
  if (values && values.content) {
    new PointText({
      point: event.point,
      content: values.content,
      fontSize: values.fontSize,
      // Text reads in black, not in the style of shapes:
      fillColor: 'black',
      strokeColor: null
    })
  }
}
