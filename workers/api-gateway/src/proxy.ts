// Forward générique via Service Binding — préserve méthode, headers (dont Cookie, essentiel
// pour que le JWT posé par auth atteigne user/tenders/payment) et body, et reconstruit la
// query string sur le chemin réécrit.
export async function proxyRequest(request: Request, service: Fetcher, targetPath: string): Promise<Response> {
  const url = new URL(request.url);
  const targetUrl = `https://internal${targetPath}${url.search}`;

  const forwarded = new Request(targetUrl, {
    method: request.method,
    headers: request.headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
  });

  return service.fetch(forwarded);
}
