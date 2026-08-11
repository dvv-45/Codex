# ProCoder — Competitive Programming Platform Backend

![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)
![Express](https://img.shields.io/badge/Express.js-Backend-black.svg)
![MongoDB](https://img.shields.io/badge/MongoDB-Database-green.svg)
![Redis](https://img.shields.io/badge/Redis-Queue-red.svg)
![BullMQ](https://img.shields.io/badge/BullMQ-Workers-orange.svg)

**ProCoder** is a scalable backend system for a competitive programming platform inspired by **LeetCode**, **Codeforces**, and **CodeChef**. It enables users to participate in contests, solve programming problems, and submit code for automated evaluation.

The system is designed with a strong focus on **high-throughput submission processing**, ensuring that thousands of concurrent submissions can be handled efficiently without overwhelming the API server.

---

## 🚀 Overview

ProCoder provides the core infrastructure required to run an online coding platform:

* 👤 User authentication and management
* 🧩 Problem creation and management
* 🏆 Contest organization
* ⚡ Distributed submission judging system
* 📊 Scalable background workers

The architecture separates API handling from heavy execution workflows using Redis queues and worker processes.

---

## 🏗️ System Architecture

The backend follows an event-driven, worker-based architecture.

### Submission Flow

1. User submits code via API
2. Submission is stored in MongoDB
3. Job pushed to Redis queue (BullMQ)
4. **Submit Worker** sends code + testcases to Judge0
5. **Poll Worker** repeatedly checks Judge0 status
6. Final result stored back in MongoDB

This design ensures the main Express server remains responsive under heavy load.

---

## ⚙️ Worker Architecture

To support large-scale concurrent submissions, ProCoder uses **Redis + BullMQ** with two specialized workers:

### 1️⃣ Submit Worker

* Consumes submission jobs from Redis
* Sends user code and testcases to **Judge0 API**
* Receives submission tokens
* Delegates status tracking to poller workers

### 2️⃣ Poll Worker

* Periodically polls Judge0 for submission status
* Updates submission results once execution completes
* Handles retry logic and failure cases

This separation allows asynchronous execution and horizontal scalability.

---

## 🛠️ Tech Stack

| Layer              | Technology         |
| ------------------ | ------------------ |
| Backend Framework  | Express.js         |
| Database           | MongoDB + Mongoose |
| Queue System       | Redis              |
| Worker System      | BullMQ             |
| Code Execution     | Judge0 API         |
| Authentication     | JWT                |
| File Upload        | Multer             |
| Environment Config | dotenv             |

---

## 📁 Project Structure

```
.
├── Router/                 # API route definitions
├── controllers/            # Business logic controllers
├── models/                 # MongoDB schemas (Mongoose)
├── services/               # External integrations & utilities
├── queues/                 # BullMQ queue definitions
├── worker/                 # Background workers & schedulers
├── config/                 # Redis and environment configuration
├── utils/                  # Helpers, logging, errors, email
├── testCases/              # Problem testcases
├── dev-data/               # Seed data and templates
├── views/                  # Server-side views (if used)
├── app.js                  # Express app setup
├── server.js               # Server entry point
└── tester.js               # Local testing utilities
```

---

## 🔄 Submission Processing Pipeline

The most critical component of ProCoder is its submission service, designed to handle burst traffic during contests while keeping the API responsive.

### 🧭 High-Level Flow

```mermaid
flowchart LR
    U[User] -->|Submit Code| API[Express API]
    API -->|Create Submission| DB[(MongoDB)]
    API -->|Enqueue Job| Q[(Redis / BullMQ)]
    Q --> SW[Submit Worker]
    SW -->|Send Code + Testcases| J[Judge0]
    SW -->|Create Poll Job| Q2[(Poll Queue)]
    Q2 --> PW[Poll Worker]
    PW -->|Check Status| J
    J -->|Result Ready| PW
    PW -->|Update Result| DB
    DB -->|Fetch Status| API
    API --> U
```

### 🔁 Sequence Diagram

```mermaid
sequenceDiagram
    participant User
    participant API as Express API
    participant Redis as Redis/BullMQ
    participant SW as Submit Worker
    participant J as Judge0
    participant PW as Poll Worker
    participant DB as MongoDB

    User->>API: POST /submissions
    API->>DB: Save submission (pending)
    API->>Redis: enqueue submit_job
    Redis->>SW: deliver job
    SW->>J: submit code + testcases
    J-->>SW: submission_token
    SW->>Redis: enqueue poll_job(token)
    loop until judged
        Redis->>PW: deliver poll_job
        PW->>J: GET status(token)
    end
    J-->>PW: final result
    PW->>DB: update submission (accepted/failed)
    User->>API: GET /submissions/:id
    API->>DB: fetch result
    API-->>User: response
```

### 🎯 Design Goals

* Prevent API blocking
* Handle burst traffic during contests
* Support thousands of concurrent submissions
* Ensure reliable result delivery

### 🧩 Key Techniques

* Queue-based job processing
* Distributed workers
* Asynchronous polling
* Persistent submission tracking


---

## 🎯 Features

* Contest management system
* Problem CRUD operations
* Secure authentication
* Distributed submission judging
* Rate limiting
* Logging and error handling
* Email utilities

---

## 🎯 Target Audience

ProCoder backend is designed for:

* Competitive programming platforms
* Coding bootcamps
* University coding contests
* Technical interview preparation systems


