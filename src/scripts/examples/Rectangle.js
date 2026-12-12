// A tool: drag to draw a rectangle, with Shift a square, with Alt from its
// center.

var path

function onMouseDrag(event) {
  if (path) {
    path.remove()
  }
  path = Path.rectangle(getRectangle(event))
  path.style = { fillColor: '#e8e8ed', strokeColor: 'black' }
}

function onMouseUp() {
  path = null
}

function getRectangle(event) {
  var size = event.point - event.downPoint
  if (event.modifiers.shift) {
    var length = Math.max(Math.abs(size.x), Math.abs(size.y))
    size = new Size(size.x < 0 ? -length : length, size.y < 0 ? -length : length)
  }
  return event.modifiers.alt
    ? new Rectangle(event.downPoint - size, event.downPoint + size)
    : new Rectangle(event.downPoint, event.downPoint + size)
}
