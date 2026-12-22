import type { Response } from "express";
export function problem(res: Response, status: number, code: string, detail: string) {
  const requestId = res.getHeader("X-Request-Id");
  if (status === 401) res.set("WWW-Authenticate", 'GitXP realm="gitxp"');
  if (status === 503) res.set("Retry-After", "5");
  return res
    .status(status)
    .type("application/problem+json")
    .json({
      type: `/problems/${code}`,
      title: code.replaceAll("_", " "),
      status,
      code,
      detail,
      requestId,
    });
}
