import { buildRequestHeaders } from "../../src/utils/http.js";

describe("buildRequestHeaders", () => {
  it("uses the Business Standard browser header profile for business-standard.com", () => {
    const headers = buildRequestHeaders("https://www.business-standard.com/rss/latest.rss");

    expect(headers.get("Sec-Ch-Ua")).toBe("\"Not-A.Brand\";v=\"24\", \"Chromium\";v=\"146\"");
    expect(headers.get("Sec-Ch-Ua-Mobile")).toBe("?0");
    expect(headers.get("Sec-Ch-Ua-Platform")).toBe("\"macOS\"");
    expect(headers.get("Accept-Language")).toBe("en-US,en;q=0.9");
    expect(headers.get("Upgrade-Insecure-Requests")).toBe("1");
    expect(headers.get("User-Agent")).toBe("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36");
    expect(headers.get("Accept")).toBe("text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7");
    expect(headers.get("Sec-Fetch-Site")).toBe("none");
    expect(headers.get("Sec-Fetch-Mode")).toBe("navigate");
    expect(headers.get("Sec-Fetch-User")).toBe("?1");
    expect(headers.get("Sec-Fetch-Dest")).toBe("document");
    expect(headers.get("Priority")).toBe("u=0, i");
    
    expect(headers.has("Host")).toBe(false);
  });

  it("keeps the default pipeline headers for other hosts", () => {
    const headers = buildRequestHeaders("https://www.livemint.com/rss/news");

    expect(headers.has("Host")).toBe(false);
    expect(headers.has("user-agent")).toBe(true);
    expect(headers.get("user-agent")).toContain("NewsIngestionPipeline");
  });
});
