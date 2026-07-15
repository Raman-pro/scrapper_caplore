import { buildRequestHeaders } from "../../src/utils/http.js";

describe("buildRequestHeaders", () => {
  it("uses the Business Standard browser header profile for business-standard.com", () => {
    const headers = buildRequestHeaders("https://www.business-standard.com/rss/latest.rss");

    expect(headers).toMatchObject({
      "Host": "www.business-standard.com",
      "Cache-Control": "max-age=0",
      "Sec-Ch-Ua": "\"Not-A.Brand\";v=\"24\", \"Chromium\";v=\"146\"",
      "Sec-Ch-Ua-Mobile": "?0",
      "Sec-Ch-Ua-Platform": "\"macOS\"",
      "Accept-Language": "en-US,en;q=0.9",
      "Upgrade-Insecure-Requests": "1",
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-User": "?1",
      "Sec-Fetch-Dest": "document",
      "Accept-Encoding": "gzip, deflate, br",
      "Priority": "u=0, i"
    });
  });

  it("keeps the default pipeline headers for other hosts", () => {
    const headers = buildRequestHeaders("https://www.livemint.com/rss/news");

    expect(headers).not.toHaveProperty("Host");
    expect(headers).toHaveProperty("user-agent");
  });
});
