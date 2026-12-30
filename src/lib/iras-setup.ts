export function getIrasSetupCompletedStepCount(
  extensionDetected: boolean,
  hasSnapshot: boolean,
): number {
  if (hasSnapshot) return 6;
  return extensionDetected ? 5 : 0;
}
