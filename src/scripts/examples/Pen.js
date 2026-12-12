// A tool: click to add corners, drag to pull out curves. Click the first
// point to close the path, press Enter or pick another tool to end it.

var path

function onMouseDown(event) {
  if (path && path.segments.length > 2 && event.point.isClose(path.firstSegment.point, 6)) {
    path.closed = true
    end()
  } else {
    if (!path) {
      path = new Path({ strokeColor: 'black' })
      path.selected = true
    }
    path.add(event.point)
  }
}

function onMouseDrag(event) {
  if (path) {
    var segment = path.lastSegment
    segment.handleOut = event.point - segment.point
    segment.handleIn = -segment.handleOut
  }
}

function onKeyDown(event) {
  if (event.key === 'enter') {
    end()
  }
}

function onDeactivate() {
  end()
}

function end() {
  if (path) {
    path.selected = false
    path = null
  }
}
