// A tool: drag to draw a line, with Shift in steps of 45°, with Alt from its
// center.

var path

function onActivate() {
  tool.cursor = 'crosshair'
}

function onMouseDrag(event) {
  if (path) {
    path.remove()
  } else {
    project.deselectAll()
  }
  var vector = event.point - event.downPoint
  if (event.modifiers.shift) {
    vector.angle = Math.round(vector.angle / 45) * 45
  }
  path = event.modifiers.alt
    ? new Path.Line(event.downPoint - vector, event.downPoint + vector)
    : new Path.Line(event.downPoint, event.downPoint + vector)
  path.selected = true
}

function onMouseUp() {
  path = null
}
