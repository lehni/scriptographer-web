// A tool with a palette: click to place a star of the palette's shape.

var values = {
  points: 5,
  radius: 40,
  inner: 50,
  color: '#e5a50a'
}

new Palette('Stars', {
  points: { type: 'number', label: 'Points', min: 3, max: 30, steppers: true },
  radius: { type: 'slider', label: 'Radius', range: [10, 200] },
  inner: { type: 'slider', label: 'Inner %', range: [10, 100] },
  color: { type: 'color', label: 'Color' },
  clear: {
    type: 'button',
    value: 'Remove all stars',
    onClick: function () {
      for (var i = 0; i < stars.length; i++) {
        stars[i].remove()
      }
      stars = []
    }
  }
}, values)

var stars = []

function onMouseDown(event) {
  var star = Path.star(event.point, values.points, values.radius * values.inner / 100, values.radius)
  star.fillColor = values.color
  star.strokeColor = null
  stars.push(star)
}
