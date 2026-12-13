// Fills the artboard with squares that turn the closer they are to its middle.

var center = new Point(400, 300)
for (var x = 20; x < 800; x += 40) {
  for (var y = 20; y < 600; y += 40) {
    var point = new Point(x, y)
    var square = Path.rectangle({ center: point, size: [24, 24] })
    var closeness = 1 - point.getDistance(center) / 500
    square.rotate(closeness * 90)
    square.strokeColor = null
    square.fillColor = { hue: 200 + closeness * 120, saturation: 0.6, brightness: 0.85 }
  }
}
