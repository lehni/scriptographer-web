// A tool: the white arrow, for the points of paths. Click a point to select
// it, with Shift to add or remove it, with Alt all of its path. Drag points,
// handles and curves to change them, with Shift held in line, and a handle
// with Alt on its own. Drag on empty space to select points with a
// rectangle, with Shift to add them, with Alt to remove them.

// How far from the pointer things are hit, in pixels of the screen:
var pointReach = 8
var curveReach = 4

var mode, moved, clicked, marquee
// What a drag changes, as it was when the drag began:
var origins, handle, bend, copied

function onActivate() {
  tool.cursor = 'direct-select'
}

function onMouseDown(event) {
  var modifiers = event.modifiers
  var hit = hitTest(event.point)
  var segment = hit && hit.segment
  // A curve is hit on its line, or anywhere on its stroke:
  var isCurve = hit && (hit.type === 'curve' || hit.type === 'stroke')
  mode = moved = clicked = handle = bend = copied = null
  if (!hit) {
    mode = 'marquee'
  } else if (hit.type === 'handle-in' || hit.type === 'handle-out') {
    var name = getHandleName(hit)
    mode = 'handle'
    handle = {
      segment: segment,
      name: name,
      other: name === 'handleIn' ? 'handleOut' : 'handleIn',
      origin: segment[name].clone(),
      isSmooth: isSmooth(segment)
    }
  } else if (hit.type === 'segment') {
    mode = 'points'
    if (modifiers.alt) {
      select(hit.item, modifiers.shift)
    } else if (modifiers.shift) {
      segment.selected = !segment.point.selected
      if (!segment.selected) {
        mode = null
      }
    } else if (!segment.point.selected) {
      project.deselectAll()
      segment.selected = true
    } else {
      clicked = segment
    }
  } else if (isCurve && !modifiers.alt) {
    // The curve alone: its path shows with the handles of the curve, and
    // with none of its points selected, which the points themselves tell.
    var curve = hit.location.curve
    project.deselectAll()
    hit.item.selected = true
    curve.handle1.selected = curve.handle2.selected = true
    mode = 'bend'
    bend = {
      curve: curve,
      time: Math.min(Math.max(hit.location.time, 0.05), 0.95),
      isSmooth1: isSmooth(curve.segment1),
      isSmooth2: isSmooth(curve.segment2)
    }
  } else {
    // The path as a whole, by its fill, or by a curve with Alt, which also
    // drags a copy of it:
    select(hit.item, modifiers.shift)
    mode = 'points'
    copied =
      isCurve && !modifiers.shift && !modifiers.command ? hit.item : null
  }
  origins = null
}

function onMouseDrag(event) {
  var modifiers = event.modifiers
  var delta = event.point - event.downPoint
  // A press that barely moves is a click:
  moved = moved || delta.length * view.zoom > 3
  if (!moved) {
    return
  }
  if (mode === 'points') {
    if (copied) {
      var copy = copied.clone()
      copied.selected = false
      copy.fullySelected = true
      copied = null
    }
    origins = (
      origins || getSelectedSegments().map(function (segment) {
        return { segment: segment, point: segment.point.clone() }
      })
    )
    if (modifiers.shift) {
      delta = lockToAxes(delta, 30)
    }
    origins.forEach(function (origin) {
      origin.segment.point = origin.point + delta
    })
  } else if (mode === 'handle') {
    var segment = handle.segment
    var vector = handle.origin + delta
    segment[handle.name] = modifiers.shift ? lockToAxes(vector, 22.5) : vector
    if (handle.isSmooth && !modifiers.alt) {
      alignHandle(segment, handle.other, handle.name)
    }
  } else if (mode === 'bend') {
    bendCurve(delta)
  } else if (mode === 'marquee') {
    if (marquee) {
      marquee.remove()
    }
    marquee = Path.rectangle({
      from: event.downPoint,
      to: event.point,
      fillColor: null,
      strokeColor: '#3584e4',
      strokeWidth: 1,
      strokeScaling: false,
      dashArray: [4, 4],
      guide: true
    })
  }
}

function onMouseUp(event) {
  var modifiers = event.modifiers
  if (clicked && !moved) {
    project.deselectAll()
    clicked.selected = true
  }
  clicked = null
  if (mode === 'marquee') {
    if (!modifiers.shift && !modifiers.alt) {
      project.deselectAll()
    }
    if (marquee) {
      var bounds = marquee.bounds
      marquee.remove()
      marquee = null
      getPaths().forEach(function (path) {
        path.segments.forEach(function (segment) {
          if (bounds.contains(segment.point)) {
            segment.selected = !modifiers.alt
          }
        })
      })
    }
  }
  mode = null
}

// The topmost thing at the point: a handle that shows, a point, a curve or
// a fill, in this order, however near the others are.
function hitTest(point) {
  var reach = pointReach / view.zoom
  var isEditable = function (hit) {
    return hit.item instanceof Path && !hit.item.guide
  }
  return (
    project.hitTest(point, {
      handles: true,
      tolerance: reach,
      match: function (hit) {
        return (
          isEditable(hit) &&
          hit.segment[getHandleName(hit)].selected &&
          !hit.segment[getHandleName(hit)].isZero()
        )
      }
    }) ||
    project.hitTest(point, {
      segments: true,
      tolerance: reach,
      match: isEditable
    }) ||
    project.hitTest(point, {
      curves: true,
      stroke: true,
      tolerance: curveReach / view.zoom,
      match: isEditable
    }) ||
    project.hitTest(point, { fill: true, tolerance: 0, match: isEditable })
  )
}

function getHandleName(hit) {
  return hit.type === 'handle-in' ? 'handleIn' : 'handleOut'
}

// Selects all points of the path, besides the selection or in its place.
function select(path, isAdded) {
  if (!isAdded) {
    project.deselectAll()
  }
  path.fullySelected = true
}

function getPaths() {
  return (project.focusedGroup || project).getItems({
    class: Path,
    match: function (path) {
      return path.visible && !path.locked && !path.guide
    }
  })
}

function getSelectedSegments() {
  var segments = []
  getPaths().forEach(function (path) {
    path.segments.forEach(function (segment) {
      if (segment.point.selected) {
        segments.push(segment)
      }
    })
  })
  return segments
}

// Moves the point of the curve that was grabbed by the given distance. A
// straight line moves with both its ends.
function bendCurve(delta) {
  var curve = bend.curve
  var segment1 = curve.segment1
  var segment2 = curve.segment2
  bend.origins = bend.origins || {
    point1: segment1.point.clone(),
    point2: segment2.point.clone(),
    handle1: segment1.handleOut.clone(),
    handle2: segment2.handleIn.clone()
  }
  var from = bend.origins
  if (from.handle1.isZero() && from.handle2.isZero()) {
    segment1.point = from.point1 + delta
    segment2.point = from.point2 + delta
  } else {
    var t = bend.time
    var u = 1 - t
    var scale = 1 / (3 * t * u * (u * u + t * t))
    segment1.handleOut = from.handle1 + delta * (u * scale)
    segment2.handleIn = from.handle2 + delta * (t * scale)
    if (bend.isSmooth1) {
      alignHandle(segment1, 'handleIn', 'handleOut')
    }
    if (bend.isSmooth2) {
      alignHandle(segment2, 'handleOut', 'handleIn')
    }
  }
}

// Whether the handles of the point lie on one line, so that it stays smooth
// when one of them moves.
function isSmooth(segment) {
  var handleIn = segment.handleIn
  var handleOut = segment.handleOut
  return (
    !handleIn.isZero() &&
    !handleOut.isZero() &&
    handleIn.isCollinear(handleOut) &&
    handleIn.dot(handleOut) < 0
  )
}

// Turns a handle of the point to lie opposite the other, keeping its length.
function alignHandle(segment, name, other) {
  var length = segment[name].length
  if (length && !segment[other].isZero()) {
    segment[name] = segment[other].normalize(-length)
  }
}

// Brings a vector onto the horizontal or vertical axis when it is within the
// given angle of it, and onto the diagonal otherwise.
function lockToAxes(vector, degrees) {
  var slope = Math.tan(degrees * Math.PI / 180)
  var x = Math.abs(vector.x)
  var y = Math.abs(vector.y)
  if (y < x * slope) {
    return new Point(vector.x, 0)
  } else if (x < y * slope) {
    return new Point(0, vector.y)
  } else {
    var length = Math.min(x, y)
    return new Point(
      vector.x < 0 ? -length : length,
      vector.y < 0 ? -length : length
    )
  }
}
