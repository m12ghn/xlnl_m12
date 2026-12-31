/** Lỗi do mất mạng (yêu cầu chưa tới được máy chủ). */
export const isNetworkError = (msg: string) => /failed to fetch|load failed|networkerror|network request failed/i.test(msg);

/** Gọi lại khi lỗi mạng, chờ dần theo `waits` (ms). Lỗi khác trả về ngay. */
export async function retryNetwork(run: () => Promise<string | null>, waits = [1500, 3000]): Promise<string | null> {
  let problem = await run();
  for (const ms of waits) {
    if (!problem || !isNetworkError(problem)) break;
    await new Promise((r) => setTimeout(r, ms));
    problem = await run();
  }
  return problem;
}
