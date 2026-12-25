import { describe, expect, it } from "vitest";
import {
  FEED_VIEWS,
  REACTIONS,
  camel,
  hubErrorText,
  hubLink,
  imageError,
  isOfficialKind,
  pageOf,
  postKindLabel,
  prependOlder,
  safeLink,
  tabFrom,
  toQuery,
  upsert,
  withoutId,
} from "./communityHub";

describe("camel", () => {
  it("camelCases keys deeply and leaves values alone", () => {
    expect(camel({ full_name: "A_b", reply_to: { sender_name: "x" }, list: [{ post_id: "p_1" }], nothing: null })).toEqual({
      fullName: "A_b",
      replyTo: { senderName: "x" },
      list: [{ postId: "p_1" }],
      nothing: null,
    });
  });

  it("keeps reaction kinds, which are values and not keys", () => {
    expect(camel({ reactions: { counts: { like: 2 }, total: 2, mine: "like" } }).reactions).toEqual({ counts: { like: 2 }, total: 2, mine: "like" });
  });
});

describe("toQuery and pageOf", () => {
  it("drops empty values and false, keeps zero-like text", () => {
    expect(toQuery({ q: "", kind: "question", pinned: false, page: 2, sort: undefined })).toBe("?kind=question&page=2");
    expect(toQuery({})).toBe("");
  });

  it("turns a server page into rows, a flag for more, and a count", () => {
    expect(pageOf({ count: 3, next: "http://x/?page=2", results: [{ full_name: "A" }] })).toEqual({ count: 3, hasNext: true, results: [{ fullName: "A" }] });
  });
});

describe("kinds and reactions", () => {
  it("knows which kinds are official", () => {
    expect(["announcement", "event", "internship", "job"].every(isOfficialKind)).toBe(true);
    expect(["text", "question", "resource", "image"].some(isOfficialKind)).toBe(false);
    expect(postKindLabel("job")).toBe("Role");
    expect(postKindLabel("mystery")).toBe("mystery");
  });

  it("has the five reactions the server accepts", () => {
    expect(REACTIONS.map((r) => r.value)).toEqual(["like", "love", "celebrate", "insightful", "curious"]);
  });

  it("offers the filters the feed endpoint takes", () => {
    expect(FEED_VIEWS.find((v) => v.value === "unanswered").params).toEqual({ kind: "question", unanswered: "true" });
    expect(FEED_VIEWS.find((v) => v.value === "mine").params).toEqual({ author: "me" });
  });
});

describe("safeLink and imageError", () => {
  it("only lets http and https through", () => {
    expect(safeLink("https://example.com/a")).toBe("https://example.com/a");
    expect(safeLink("http://example.com")).toBe("http://example.com/");
    expect(safeLink("javascript:alert(1)")).toBe("");
    expect(safeLink("data:text/html,x")).toBe("");
    expect(safeLink("not a url")).toBe("");
    expect(safeLink("")).toBe("");
  });

  it("checks type and size of a picture like the server", () => {
    expect(imageError(null)).toBe("");
    expect(imageError({ type: "image/png", size: 100 })).toBe("");
    expect(imageError({ type: "image/gif", size: 100 })).toBe("Choose a JPG or PNG image.");
    expect(imageError({ type: "image/jpeg", size: 3 * 1024 * 1024 })).toBe("The image is larger than 2 MB.");
  });
});

describe("hubErrorText", () => {
  it("puts known codes in plain words and keeps the server's own sentence otherwise", () => {
    expect(hubErrorText({ code: "official_only", message: "x" })).toMatch(/community team can post/);
    expect(hubErrorText({ code: "restricted", message: "The community team has restricted your account until 03 Dec 2026." })).toMatch(/restricted your account/);
    expect(hubErrorText({ status: 429, message: "Request was throttled." })).toMatch(/too quickly/);
    expect(hubErrorText(null)).toBe("");
  });
});

describe("list helpers", () => {
  const rows = [{ id: "a", n: 1 }, { id: "b", n: 2 }];

  it("upserts without duplicating", () => {
    expect(upsert(rows, { id: "b", n: 9 })).toEqual([{ id: "a", n: 1 }, { id: "b", n: 9 }]);
    expect(upsert(rows, { id: "c", n: 3 })).toHaveLength(3);
    expect(upsert(rows, { id: "c", n: 3 }, { atStart: true })[0].id).toBe("c");
  });

  it("puts older messages in front and skips ones already shown", () => {
    expect(prependOlder(rows, [{ id: "z" }, { id: "a" }]).map((r) => r.id)).toEqual(["z", "a", "b"]);
    expect(withoutId(rows, "a")).toEqual([{ id: "b", n: 2 }]);
  });
});

describe("links into the hub", () => {
  it("builds the member and team links the server uses in notifications", () => {
    expect(hubLink("c1", { tab: "chat" })).toBe("/candidate/communities/c1?tab=chat");
    expect(hubLink("c1", { team: true, tab: "reports", post: "p1" })).toBe("/company/community/c1/hub?tab=reports&post=p1");
    expect(hubLink("c1")).toBe("/candidate/communities/c1");
  });

  it("falls back to the feed for an unknown tab, and hides reports from members", () => {
    expect(tabFrom("chat", false)).toBe("chat");
    expect(tabFrom("reports", false)).toBe("feed");
    expect(tabFrom("reports", true)).toBe("reports");
    expect(tabFrom("nonsense", true)).toBe("feed");
    expect(tabFrom(null, false)).toBe("feed");
  });
});
