import { splitPullRefs } from "../pull-refs";

describe("splitPullRefs", () => {
  it("returns plain text as one part", () => {
    expect(splitPullRefs("Nothing to link here.")).toEqual(["Nothing to link here."]);
  });

  it("splits out each #number, keeping the words around it", () => {
    expect(splitPullRefs("Merge #94, then #155?")).toEqual(["Merge ", { number: 94 }, ", then ", { number: 155 }, "?"]);
  });

  it("links a number at the start or end of the text", () => {
    expect(splitPullRefs("#7 and #8")).toEqual([{ number: 7 }, " and ", { number: 8 }]);
  });

  it.each(["C#12", "abc#12", "#12abc", "#12_x", "&#12;", "see /issues/#12", "##12", "#0", "#012", "#12345678"])(
    "does not link %s",
    (text) => {
      expect(splitPullRefs(text)).toEqual([text]);
    },
  );

  it("links a number inside brackets or after punctuation", () => {
    expect(splitPullRefs("(#94)")).toEqual(["(", { number: 94 }, ")"]);
    expect(splitPullRefs("PR #94.")).toEqual(["PR ", { number: 94 }, "."]);
  });
});
