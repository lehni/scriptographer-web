// A tool: click to select, shift-click to add, drag to move the selection,
// drag on empty space to select with a rectangle, Backspace to delete.

var mode, marquee

function onMouseDown(event) {
  var hit = project.hitTest(event.point, { fill: true, stroke: true, tolerance: 4 })
  // The item at the top, below its layer:
  var item = hit && hit.item
  while (item && !(item.parent instanceof Layer)) {
    item = item.parent
  }
  if (item) {
    if (event.modifiers.shift) {
      item.selected = !item.selected
    } else if (!item.selected) {
      project.deselectAll()
      item.selected = true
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
  if (mode === 'move') {
    var items = project.selectedItems
    for (var i = 0; i < items.length; i++) {
      if (items[i].parent instanceof Layer) {
        items[i].position += event.delta
      }
    }
  } else {
    if (marquee) {
      marquee.remove()
    }
    marquee = Path.rectangle({
      from: event.downPoint,
      to: event.point,
      strokeColor: '#3584e4',
      dashArray: [4, 4],
      guide: true
    })
  }
}

function onMouseUp(event) {
  if (marquee) {
    var bounds = marquee.bounds
    marquee.remove()
    marquee = null
    var items = project.activeLayer.children
    for (var i = 0; i < items.length; i++) {
      if (bounds.intersects(items[i].bounds)) {
        items[i].selected = true
      }
    }
  }
}

function onKeyDown(event) {
  if (event.key === 'backspace' || event.key === 'delete') {
    var items = project.selectedItems
    for (var i = items.length - 1; i >= 0; i--) {
      items[i].remove()
    }
    return false
  }
}
