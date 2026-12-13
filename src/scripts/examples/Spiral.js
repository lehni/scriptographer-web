// Asks for the shape of a spiral, then draws it.

var values = await Dialog.prompt('Spiral', {
  turns: { type: 'number', label: 'Turns', value: 6, min: 1, max: 40 },
  spacing: { type: 'slider', label: 'Spacing', value: 8, range: [2, 30] },
  color: { type: 'color', label: 'Color', value: '#c01c28' }
})

if (values) {
  var center = new Point(400, 300)
  var path = new Path({ fillColor: null, strokeColor: values.color, strokeWidth: 2 })
  var steps = values.turns * 36
  for (var i = 0; i <= steps; i++) {
    var angle = i * 10
    var radius = i / 36 * values.spacing * 6
    path.add(center + new Point({ angle: angle, length: radius }))
  }
  path.smooth()
}
