// A tool: the pen. Click to add corners, drag to pull out curves, with Shift
// held in line, with Alt one handle alone, with the space bar to move the
// point. Click the first point to close the path, the last to take back its
// handle, a curve to add a point and a point to remove it. Enter or Escape
// end the path, Backspace takes back its last point. Page Up and Page Down
// step through its points, and Alt with the arrows moves the handles of the
// one that is selected, with Shift by 10. Click the end of an open path to
// go on with it, and with Alt a point to turn it into a corner, or drag from
// it for a curve.

// How far from the pointer things are hit, in pixels of the screen:
var reach = 3

// The arrow keys, as the vectors that they stand for:
var arrows = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }

var path, drag, moved

function onActivate() {
  tool.cursor = 'pen'
}

function onDeactivate() {
  end()
}

function onMouseMove(event) {
  tool.cursor = {
    close: 'pen-close',
    resume: 'pen-continue',
    insert: 'pen-add',
    remove: 'pen-remove'
  }[getAction(event).type] || 'pen'
}

function onMouseDown(event) {
  var action = getAction(event)
  var segment = action.segment
  drag = moved = null
  if (action.type === 'grab') {
    drag = { segment: segment, name: action.name }
  } else if (action.type === 'close') {
    drag = { segment: segment, isClosing: true }
  } else if (action.type === 'retract') {
    segment.handleOut = 0
    drag = { segment: segment, name: 'handleOut' }
  } else if (action.type === 'remove') {
    segment.remove()
  } else if (action.type === 'insert') {
    action.location.curve.divideAtTime(action.location.time)
  } else if (action.type === 'convert') {
    segment.handleIn = segment.handleOut = 0
    drag = { segment: segment, isConverting: true }
  } else if (action.type === 'resume') {
    path = action.path
    if (segment === path.firstSegment) {
      path.reverse()
    }
    project.deselectAll()
    path.lastSegment.selected = true
  } else {
    var point = event.point
    if (path) {
      if (event.modifiers.shift) {
        var last = path.lastSegment.point
        point = last + turnTo45(point - last)
      }
    } else {
      path = new Path()
    }
    // The last point alone shows as the one the path goes on from, also
    // after other points were selected meanwhile:
    project.deselectAll()
    segment = path.add(point)
    segment.selected = true
    drag = { segment: segment }
  }
}

function onMouseDrag(event) {
  // A press that barely moves is a click:
  moved = moved || (event.point - event.downPoint).length * view.zoom > 3
  if (drag && moved) {
    var segment = drag.segment
    if (Key.isDown('space')) {
      segment.point += event.delta
    } else {
      var handle = event.point - segment.point
      if (event.modifiers.shift) {
        handle = turnTo45(handle)
      }
      if (drag.name) {
        segment[drag.name] = handle
      } else {
        segment.handleOut = handle
        // With Alt, the handle before stays as it is, unless Alt is held
        // for turning the point into a curve:
        if (!event.modifiers.alt || drag.isConverting) {
          segment.handleIn = -handle
        }
      }
    }
  }
}

function onMouseUp() {
  if (drag && drag.isClosing) {
    path.closed = true
    end()
  }
  drag = null
}

// The keys of a path that is being drawn are not the app's. They are claimed
// with preventDefault(): returning false would also stop the handlers after
// this one, and with them the step that the app makes of the key.
function onKeyDown(event) {
  if (getPath()) {
    if (event.key === 'enter' || event.key === 'escape') {
      end()
      event.preventDefault()
    } else if (event.key === 'backspace' || event.key === 'delete') {
      path.lastSegment.remove()
      if (path.segments.length) {
        path.lastSegment.selected = true
      } else {
        path.remove()
        path = null
      }
      event.preventDefault()
    } else if (event.key === 'page-up' || event.key === 'page-down') {
      var segments = path.segments
      var index = getCurrent().index + (event.key === 'page-up' ? -1 : 1)
      project.deselectAll()
      segments[Math.min(Math.max(index, 0), segments.length - 1)].selected =
        true
      event.preventDefault()
    } else if (event.modifiers.alt && arrows[event.key]) {
      var segment = getCurrent()
      var handleIn = segment.handleIn
      var isSmooth = !handleIn.isZero() && !segment.handleOut.isZero() &&
        handleIn.isCollinear(segment.handleOut)
      segment.handleOut += (
        new Point(arrows[event.key]) * (event.modifiers.shift ? 10 : 1)
      )
      // The handle before stays in line, as it was:
      if (isSmooth) {
        segment.handleIn = -segment.handleOut.normalize(handleIn.length)
      }
      event.preventDefault()
    }
  }
}

// The point of the path that the keys change: the one that is selected, or
// its last.
function getCurrent() {
  return path.segments.find(function (segment) {
    return segment.point.selected
  }) || path.lastSegment
}

// The path that is being drawn, unless undo took it away.
function getPath() {
  if (path && !path.isInserted()) {
    path = null
  }
  return path
}

// Ends the path, open. One point alone is no path.
function end() {
  if (getPath()) {
    if (path.segments.length < 2) {
      path.remove()
    } else {
      path.selected = false
    }
  }
  path = null
}

// What a press at the pointer does, which the cursor shows before.
function getAction(event) {
  var point = event.point
  var modifiers = event.modifiers
  var distance = reach / view.zoom
  var isPlain = !modifiers.shift && !modifiers.alt
  if (getPath()) {
    var first = path.firstSegment
    var last = path.lastSegment
    if (modifiers.alt) {
      var name = ['handleOut', 'handleIn'].find(function (name) {
        return !last[name].isZero() &&
          point.isClose(last.point + last[name], distance)
      })
      if (name) {
        return { type: 'grab', segment: last, name: name }
      }
    }
    if (path.segments.length > 1 && point.isClose(first.point, distance)) {
      return { type: 'close', segment: first }
    } else if (point.isClose(last.point, distance)) {
      return { type: 'retract', segment: last }
    }
    return isPlain && getEdit(path, point, distance) || { type: 'add' }
  } else {
    // From the top:
    var paths = (project.focusedGroup || project).getItems({
      class: Path,
      match: function (path) {
        return path.visible && !path.locked && !path.guide
      }
    }).reverse()
    for (var i = 0; i < paths.length; i++) {
      var other = paths[i]
      var segment = other.segments.find(function (segment) {
        return point.isClose(segment.point, distance)
      })
      var isEnd = segment && !other.closed &&
        (segment === other.firstSegment || segment === other.lastSegment)
      if (segment && modifiers.alt) {
        return { type: 'convert', segment: segment }
      } else if (isEnd && isPlain) {
        return { type: 'resume', path: other, segment: segment }
      } else if (isPlain && other.selected) {
        var edit = getEdit(other, point, distance)
        if (edit) {
          return edit
        }
      }
    }
    return { type: 'add' }
  }
}

// The point of the path to remove at the pointer, or the place on a curve to
// add one. The ends of an open path are not removed, and a path keeps two
// points.
function getEdit(path, point, distance) {
  var segments = path.segments
  var segment = segments.find(function (segment) {
    return point.isClose(segment.point, distance)
  })
  if (segment) {
    var isEnd = !path.closed &&
      (segment === path.firstSegment || segment === path.lastSegment)
    return isEnd || segments.length < 3
      ? null
      : { type: 'remove', segment: segment }
  } else {
    var location = path.getNearestLocation(point)
    return location && location.distance <= distance &&
      location.time > 0 && location.time < 1
      ? { type: 'insert', location: location }
      : null
  }
}

// Turns a vector to the nearest of the eight directions, at its length.
function turnTo45(vector) {
  var turned = vector.clone()
  turned.angle = Math.round(vector.angle / 45) * 45
  return turned
}
