// A tool: drag to draw an ellipse, with Shift a circle, with Alt from its
// center. It takes the style of new items, which the Properties panel shows.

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
  var size = event.point - event.downPoint
  if (event.modifiers.shift) {
    var length = Math.max(Math.abs(size.x), Math.abs(size.y))
    size = new Size(size.x < 0 ? -length : length, size.y < 0 ? -length : length)
  }
  path = Path.ellipse(
    event.modifiers.alt
      ? new Rectangle(event.downPoint - size, event.downPoint + size)
      : new Rectangle(event.downPoint, event.downPoint + size)
  )
  path.selected = true
}

function onMouseUp() {
  path = null
}
