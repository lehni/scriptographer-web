// A tool: drag to draw an ellipse, with Shift a circle, with Alt from its
// center. It takes the style of new items, which the Design tab shows.

var path

function onMouseDrag(event) {
  if (path) {
    path.remove()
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
}

function onMouseUp() {
  path = null
}
