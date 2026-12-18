/** Keep old saved cards and shared links visually in step with the renamed catalog entry. */
export function profileDisplayName(name: string): string {
  return name === "Santa Christmas Sleigh \u{1F6F7}" ? "Santa Christmas Sleigh" : name;
}
