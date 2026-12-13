// Animates a wave across the artboard until you stop it.

var path = new Path({
  fillColor: null,
  strokeColor: '#1a5fb4',
  strokeWidth: 6,
  strokeCap: 'round'
})
var count = 12
for (var i = 0; i <= count; i++) {
  path.add(new Point(i / count * 800, 300))
}

function onFrame(event) {
  for (var i = 0; i <= count; i++) {
    var segment = path.segments[i]
    segment.point.y = 300 + Math.sin(event.time * 3 + i) * 60
  }
  path.smooth()
}
