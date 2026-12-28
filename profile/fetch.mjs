import fs from "node:fs/promises";
import path from "node:path";

const configPath = path.resolve("profile/config.json");
const outDir = path.resolve("profile/data");
const outPath = path.join(outDir, "github.json");
const avatarOut = path.join(outDir, "avatar.png");

const config = JSON.parse(await fs.readFile(configPath, "utf8"));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log(
    "No GITHUB_TOKEN provided. Skipping live fetch; render.mjs will use sample data.",
  );
  process.exit(0);
}

const query = `
query($login: String!) {
  user(login: $login) {
    avatarUrl(size: 400)
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER) {
    totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      totalCommitContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { contributionCount date color } }
      }
    }
  }
}
`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    Authorization: `bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "heytiwari-profile-cards",
  },
  body: JSON.stringify({ query, variables: { login: config.username } }),
});

if (!res.ok) {
  console.error(`GitHub API error: ${res.status} ${res.statusText}`);
  process.exit(1);
}

const json = await res.json();
if (json.errors) {
  console.error("GraphQL errors:", json.errors);
  process.exit(1);
}

const u = json.data.user;
await fs.mkdir(outDir, { recursive: true });

if (u.avatarUrl) {
  const avatarRes = await fetch(u.avatarUrl);
  if (avatarRes.ok) {
    const buf = Buffer.from(await avatarRes.arrayBuffer());
    await fs.writeFile(avatarOut, buf);
    console.log("Downloaded GitHub DP to profile/data/avatar.png");
  }
}

const langMap = new Map();
let stars = 0;
for (const repo of u.repositories.nodes) {
  stars += repo.stargazerCount;
  for (const edge of repo.languages.edges) {
    const prev = langMap.get(edge.node.name) || {
      size: 0,
      color: edge.node.color || "#E1141A",
    };
    langMap.set(edge.node.name, {
      size: prev.size + edge.size,
      color: prev.color,
    });
  }
}

const data = {
  fetchedAt: new Date().toISOString(),
  avatarUrl: u.avatarUrl,
  commits: u.contributionsCollection.totalCommitContributions,
  prs: u.pullRequests.totalCount,
  issues: u.issues.totalCount,
  stars,
  repos: u.repositories.totalCount,
  followers: u.followers.totalCount,
  languages: [...langMap.entries()]
    .map(([name, info]) => ({ name, size: info.size, color: info.color }))
    .sort((a, b) => b.size - a.size),
  calendar: u.contributionsCollection.contributionCalendar,
};

await fs.writeFile(outPath, JSON.stringify(data, null, 2));
console.log(
  `Saved GitHub data for ${config.username} to profile/data/github.json`,
);
