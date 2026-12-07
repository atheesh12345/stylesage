/** Per-item wear counts; implemented with the wear log in milestone 6. */
export async function wearStats(_userId: string): Promise<Map<string, { count: number; last?: Date }>> {
  return new Map();
}
