const config = {
  extends: ["@commitlint/config-conventional"],
  ignores: [(commit) => commit.includes("Signed-off-by: dependabot[bot]")],
};

export default config;
