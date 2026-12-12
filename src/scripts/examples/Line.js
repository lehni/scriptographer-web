// A tool: drag to draw a line, with Shift in steps of 45°.

var path

function onMouseDrag(event) {
  if (path) {
    path.remove()
  }
  var vector = event.point - event.downPoint
  if (event.modifiers.shift) {
    vector.angle = Math.round(vector.angle / 45) * 45
  }
  path = new Path.Line(event.downPoint, event.downPoint + vector)
  path.strokeColor = 'black'
}

function onMouseUp() {
  path = null
}
