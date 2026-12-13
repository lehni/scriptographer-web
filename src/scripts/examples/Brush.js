// A tool: a brush whose stroke gets wider the faster you drag.

var path

function onMouseDown(event) {
  path = new Path({ fillColor: 'black', strokeColor: null })
  path.add(event.point)
}

function onMouseDrag(event) {
  // Perpendicular to the drag, as long as the drag is fast:
  var step = event.delta / 2
  step.angle += 90
  path.add(event.middlePoint + step)
  path.insert(0, event.middlePoint - step)
}

function onMouseUp(event) {
  path.add(event.point)
  path.closed = true
  path.smooth()
}

tool.minDistance = 4
tool.maxDistance = 40
