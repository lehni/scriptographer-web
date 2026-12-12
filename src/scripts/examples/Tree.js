// Grows a tree, a different one each run.

function branch(point, vector, depth) {
  var end = point + vector
  Path.line({
    from: point,
    to: end,
    strokeColor: new Color(0.35, 0.25, 0.15),
    strokeWidth: depth * 1.5,
    strokeCap: 'round'
  })
  if (depth > 1) {
    var count = Math.random() < 0.3 ? 3 : 2
    for (var i = 0; i < count; i++) {
      var next = vector * (0.65 + Math.random() * 0.15)
      next.angle += (i - (count - 1) / 2) * 30 + (Math.random() - 0.5) * 20
      branch(end, next, depth - 1)
    }
  } else {
    Path.circle({
      center: end,
      radius: 3 + Math.random() * 4,
      fillColor: { hue: 90 + Math.random() * 60, saturation: 0.6, brightness: 0.7 },
      opacity: 0.8
    })
  }
}

branch(new Point(400, 580), new Point(0, -120), 9)
