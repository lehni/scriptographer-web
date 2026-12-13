// Circles a dot around the middle of the artboard until you stop it, next to
// any other animation.

var center = new Point(400, 300)
var dot = Path.circle({ center: center, radius: 14, fillColor: '#e01b24', strokeColor: null })

function onFrame(event) {
  dot.position = center + new Point({ angle: event.time * 90, length: 160 })
}
