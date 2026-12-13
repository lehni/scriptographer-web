// A tool: drag to draw a circle from its center, in a new color each time.

function onMouseDrag(event) {
  if (circle) {
    circle.remove()
  }
  circle = Path.circle(event.downPoint, event.downPoint.getDistance(event.point))
  circle.fillColor = color
  circle.strokeColor = null
}

function onMouseDown() {
  circle = null
  color = new Color({ hue: Math.random() * 360, saturation: 0.7, brightness: 0.9 })
}

var circle, color
