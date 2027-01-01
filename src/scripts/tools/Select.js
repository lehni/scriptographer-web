// A tool: the black arrow, for whole items. Click to select, with Shift to
// add or remove, drag to move the selection, with Shift held in line, with
// Alt a copy of it. Drag on empty space to select with a rectangle.

var mode, moved, clicked, marquee, origins, lastDelta

function onMouseDown(event) {
  var hit = project.hitTest(event.point, { fill: true, stroke: true })
  // The item at the top, below its layer or the group being edited:
  var item = hit && hit.item
  while (item && !isTopItem(item)) {
    item = item.parent
  }
  moved = false
  clicked = null
  origins = null
  lastDelta = null
  if (item) {
    if (event.modifiers.shift) {
      if (item.selected) {
        item.fullySelected = false
      } else {
        item.selected = true
      }
    } else if (!item.selected) {
      project.deselectAll()
      item.selected = true
    } else {
      clicked = item
    }
    mode = 'move'
  } else {
    if (!event.modifiers.shift) {
      project.deselectAll()
    }
    mode = 'select'
  }
}

function onMouseDrag(event) {
  var delta = event.point - event.downPoint
  // A press that barely moves is a click:
  moved = moved || delta.length * view.zoom > 3
  if (!moved) {
    return
  }
  if (mode === 'move') {
    if (!origins) {
      origins = project.selectedItems.filter(isTopItem).map(function (item) {
        return { item: item, position: item.position.clone(), copy: null }
      })
    }
    lastDelta = delta
    updateMove(event.modifiers)
  } else {
    if (marquee) {
      marquee.remove()
    }
    marquee = Path.rectangle({
      from: event.downPoint,
      to: event.point,
      // New items take the current style, but this one has no fill:
      fillColor: null,
      strokeColor: '#3584e4',
      // One pixel wide at any zoom, with dashes that stay the same too:
      strokeWidth: 1,
      strokeScaling: false,
      dashArray: [4, 4],
      guide: true
    })
  }
}

function onKeyDown(event) {
  if (origins && (event.key === 'alt' || event.key === 'shift')) {
    updateMove(event.modifiers)
  }
}

var onKeyUp = onKeyDown

function onMouseUp(event) {
  if (clicked && !moved) {
    project.deselectAll()
    clicked.selected = true
  }
  clicked = origins = lastDelta = mode = null
  if (marquee) {
    var area = marquee
    marquee.remove()
    marquee = null
    // In every layer that can be changed, as clicks select there too, or in
    // the group being edited:
    var group = project.focusedGroup
    var containers = group ? [group] : project.layers
    containers.forEach(function (container) {
      if (container.visible && !container.locked) {
        container.children.forEach(function (item) {
          if (item.visible && !item.locked && touches(item, area)) {
            if (event.modifiers.shift && item.selected) {
              item.fullySelected = false
            } else {
              item.selected = true
            }
          }
        })
      }
    })
  }
}

function isTopItem(item) {
  var group = project.focusedGroup
  return group ? item.parent === group : item.parent instanceof Layer
}

function updateMove(modifiers) {
  var delta = modifiers.shift ? lockToAxes(lastDelta, 30) : lastDelta
  origins.forEach(function (origin) {
    if (modifiers.alt) {
      if (!origin.copy) {
        origin.item.position = origin.position
        origin.copy = origin.item.clone()
        // With all that is selected inside:
        origin.item.fullySelected = false
        origin.copy.selected = true
      }
      origin.copy.position = origin.position + delta
    } else {
      if (origin.copy) {
        origin.copy.remove()
        origin.copy = null
        origin.item.selected = true
      }
      origin.item.position = origin.position + delta
    }
  })
}

function touches(item, area) {
  if (item instanceof Group) {
    return (
      (!item.clipped || item.firstChild.intersects(area)) &&
      item.children.some(function (child) {
        return child.visible && !child.locked && touches(child, area)
      })
    )
  } else if (item instanceof PathItem && !item.hasFill()) {
    return (
      item.getIntersections(area).length > 0 ||
      hasPointInside(item, area.bounds)
    )
  } else if (item instanceof Shape && !item.hasFill()) {
    return touches(item.toPath({ insert: false }), area)
  } else {
    return item.intersects(area)
  }
}

function hasPointInside(item, bounds) {
  return item instanceof CompoundPath
    ? item.children.some(function (child) {
        return hasPointInside(child, bounds)
      })
    : item.segments.length > 0 && bounds.contains(item.firstSegment.point)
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
    return new Point(vector.x < 0 ? -length : length, vector.y < 0 ? -length : length)
  }
}
