
const URL = "http://127.0.0.1:8000/api/v1/submissions";

async function sendRequest(i) {
  const res = await fetch(URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Cookie": "token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY5MGNmYjFhZGUzZGMyZDg2ZjU5MDEyZCIsImlhdCI6MTc2MjUwMzI3MSwiZXhwIjoxNzYzMTA4MDcxfQ.Z0UbSHn2S9bhPn8H6T_yLLoYEZUEsMrWFkYzLDhlAy0"
    },
    body: JSON.stringify({ "problemId" : "6940fa2adcb48e139ac9f7ac" ,
        "languageCode" : 53,
        "sourceCode" : "#include <bits/stdc++.h>\nusing namespace std;\nusing ll = long long;\n#define fastio() ios_base::sync_with_stdio(false), cin.tie(nullptr), cout.tie(nullptr);\n#define pm cout << -1 << endl\n#define print(v) for(auto a : v)cout << a << ' ';cout << endl\n#define all(v) v.begin() , v.end()\n#define ff first\n#define ss second\nusing ld = long double;\n\nvoid solve() {\n    int a , b;\n    cin >> a >> b;\n    cout << a + b << endl;\n}\n\nint main() {\n    fastio();\n    int t = 1;\n    while(t--) solve();\n    return 0;\n}"
    }),
  });

  return res.status;
}

async function main() {
  const requests = [];

  for (let i = 0; i < 200 ; i++) {
    requests.push(sendRequest(i));
  }

  const results = await Promise.all(requests);
  console.log(results);
}

main();
