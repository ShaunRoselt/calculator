import screen from './screen.json' with { type: 'json' };

const screenAspect = screen.width / screen.height;

export function createBackground(world) {
  const root = world.FindChildTraverse('root');
  root.style.brightness = '0.45';
  root.style.horizontalAlign = 'center';
  let viewAspect;
  let textureAspect;
  let pending;

  function fit() {
    // The camera sees the full height and a centered slice of the screen.
    const { aspectRatio } = GameInterfaceAPI.GetWindowDimensions();
    if (aspectRatio > 0 && Number.isFinite(aspectRatio) && aspectRatio !== viewAspect) {
      root.style.width = `height-percentage(${aspectRatio * 100}%)`;
      viewAspect = aspectRatio;
    }

    // A live resolution change also resizes the texture, but the map's
    // screen keeps its physical dimensions. Undo that horizontal stretch.
    const ratio = world.actuallayoutwidth / world.actuallayoutheight;
    if (ratio > 0 && Number.isFinite(ratio) && ratio !== textureAspect) {
      root.style.transform = `scale3d(${ratio / screenAspect}, 1, 1)`;
      textureAspect = ratio;
    }
  }

  // P2:CE can apply the new video mode and resize the texture on separate
  // frames. Check both while the menu or developer console is visible.
  function watch() {
    pending = undefined;
    if (!world.IsValid()) return;
    fit();
    pending = $.Schedule(0.2, watch);
  }

  fit();
  return {
    show() {
      if (pending === undefined) watch();
    },
    hide() {
      if (pending !== undefined) $.CancelScheduled(pending);
      pending = undefined;
    },
  };
}
