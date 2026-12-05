export const EXCLUSIVE_COMPOSER_TOOLS = [
  'imageMode',
  'smartCode',
  'bugFixer',
  'websiteBuilder',
  'agentMode',
  'videoMode',
  'phoneControl'
];

export function selectComposerToolState(currentState = {}, toolKey = '') {
  const safe = {
    deepThinking: Boolean(currentState.deepThinking),
    imageMode: Boolean(currentState.imageMode),
    smartCode: Boolean(currentState.smartCode),
    bugFixer: Boolean(currentState.bugFixer),
    websiteBuilder: Boolean(currentState.websiteBuilder),
    agentMode: Boolean(currentState.agentMode),
    videoMode: Boolean(currentState.videoMode),
    phoneControl: Boolean(currentState.phoneControl)
  };

  if (toolKey === 'deepThinking') {
    return {
      ...safe,
      deepThinking: !safe.deepThinking
    };
  }

  if (!EXCLUSIVE_COMPOSER_TOOLS.includes(toolKey)) {
    return safe;
  }

  const nextActive = !safe[toolKey];
  const updated = { ...safe };
  for (const key of EXCLUSIVE_COMPOSER_TOOLS) {
    updated[key] = key === toolKey ? nextActive : false;
  }
  return updated;
}

export function measureToolsRailOverflow({
  containerLeft = 0,
  containerRight = 0,
  firstRectLeft = 0,
  firstRectRight = 0,
  lastRectLeft = 0,
  lastRectRight = 0,
  scrollWidth = 0,
  clientWidth = 0,
  tolerance = 2
} = {}) {
  const contentLeft = Math.min(firstRectLeft, lastRectLeft);
  const contentRight = Math.max(firstRectRight, lastRectRight);
  const sizeOverflow = scrollWidth - clientWidth > tolerance;
  const edgeOverflowLeft = contentLeft < containerLeft - tolerance;
  const edgeOverflowRight = contentRight > containerRight + tolerance;
  const isScrollable = Boolean(sizeOverflow || edgeOverflowLeft || edgeOverflowRight);

  return {
    isScrollable,
    hasMoreLeft: isScrollable && edgeOverflowLeft,
    hasMoreRight: isScrollable && edgeOverflowRight
  };
}

export function computeToolsRailScrollStep(clientWidth = 300, direction = 'left') {
  const safeWidth = Number.isFinite(Number(clientWidth)) && Number(clientWidth) > 0
    ? Number(clientWidth)
    : 300;
  const magnitude = Math.max(140, Math.round(safeWidth * 0.68));
  return direction === 'right' ? magnitude : -magnitude;
}
