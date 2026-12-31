export function getIrasSetupCompletedStepCount(
  extensionDetected: boolean,
  hasSnapshot: boolean,
): number {
  if (!extensionDetected) return 0;
  return hasSnapshot ? 6 : 5;
}
