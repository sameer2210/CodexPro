import { AppError } from "../common/errors/AppError.js";
import SystemDesignModule from "../models/systemDesignModule.model.js";
import SystemDesignProgress from "../models/systemDesignProgress.model.js";

const SEED_MODULES = [
  {
    slug: "scalability",
    title: "Scalability Fundamentals",
    category: "fundamentals",
    summary: "Vertical vs. horizontal scaling, stateless services, and bottleneck elimination.",
    sections: [
      {
        heading: "Horizontal vs. Vertical Scaling",
        body: "Vertical scaling upgrades CPU/RAM on one node; horizontal scaling adds nodes behind a load balancer for fault tolerance and linear capacity.",
      },
      {
        heading: "Stateless Application Tier",
        body: "Keep session/auth state in external stores (Redis/DB/JWT) so any application instance can serve any request.",
      },
    ],
    diagramNodes: [
      { id: "client", label: "Clients", role: "Edge" },
      { id: "lb", label: "Load Balancer", role: "Router" },
      { id: "app1", label: "App Node 1", role: "Stateless" },
      { id: "app2", label: "App Node 2", role: "Stateless" },
      { id: "db", label: "Primary DB", role: "Storage" },
    ],
    diagramEdges: [
      { from: "client", to: "lb", label: "HTTPS" },
      { from: "lb", to: "app1", label: "Round Robin" },
      { from: "lb", to: "app2", label: "Round Robin" },
      { from: "app1", to: "db", label: "Pool" },
      { from: "app2", to: "db", label: "Pool" },
    ],
    quiz: [
      {
        questionId: "sc-1",
        prompt: "Why must application servers be stateless for horizontal scaling?",
        options: [
          "To eliminate databases",
          "So any node can handle any request without sticky sessions",
          "To avoid TLS encryption",
        ],
        correctIndex: 1,
        explanation: "Stateless tiers allow load balancers to route freely and recover seamlessly from node failures.",
      },
    ],
  },
  {
    slug: "load-balancing",
    title: "Load Balancing & Routing",
    category: "scalability",
    summary: "L4 vs. L7 load balancing, health checks, consistent hashing, and failover.",
    sections: [
      {
        heading: "Algorithms",
        body: "Round-robin, least-connections, and consistent hashing distribute traffic while health checks remove unhealthy nodes.",
      },
    ],
    diagramNodes: [
      { id: "dns", label: "DNS / CDN", role: "Edge" },
      { id: "l7", label: "L7 Reverse Proxy", role: "Ingress" },
      { id: "pool", label: "Backend Pool", role: "Compute" },
    ],
    diagramEdges: [
      { from: "dns", to: "l7", label: "Anycast" },
      { from: "l7", to: "pool", label: "Health-checked" },
    ],
    quiz: [
      {
        questionId: "lb-1",
        prompt: "Which OSI layer inspects HTTP paths and headers for routing?",
        options: ["Layer 4", "Layer 7", "Layer 2"],
        correctIndex: 1,
        explanation: "Layer 7 (Application) load balancers inspect HTTP paths, headers, and cookies.",
      },
    ],
  },
  {
    slug: "caching",
    title: "Caching Strategies",
    category: "scalability",
    summary: "Cache-aside, write-through, TTL eviction, stampede mitigation, and CDN edge caching.",
    sections: [
      {
        heading: "Cache-Aside Pattern",
        body: "Application checks cache first; on miss, reads DB and populates cache with a bounded TTL.",
      },
    ],
    diagramNodes: [
      { id: "app", label: "API Service", role: "Compute" },
      { id: "redis", label: "Redis Cache", role: "In-Memory" },
      { id: "db", label: "Database", role: "Disk" },
    ],
    diagramEdges: [
      { from: "app", to: "redis", label: "1. Read/Hit" },
      { from: "app", to: "db", label: "2. Miss Fallback" },
    ],
    quiz: [
      {
        questionId: "ca-1",
        prompt: "What prevents a cache stampede on popular keys expiring simultaneously?",
        options: [
          "Request coalescing / mutex lock or jittered TTL",
          "Disabling indexes",
          "Increasing JWT expiry",
        ],
        correctIndex: 0,
        explanation: "Singleflight coalescing or jittered TTL prevents thundering herds on the database.",
      },
    ],
  },
  {
    slug: "database-design",
    title: "Databases, Replication & Sharding",
    category: "databases",
    summary: "SQL vs NoSQL trade-offs, read replicas, partitioning keys, and indexing.",
    sections: [
      {
        heading: "Replication & Sharding",
        body: "Read replicas scale read throughput; horizontal sharding partitions write load across shard keys.",
      },
    ],
    diagramNodes: [
      { id: "primary", label: "Primary DB", role: "Writes" },
      { id: "rep1", label: "Read Replica 1", role: "Reads" },
      { id: "rep2", label: "Read Replica 2", role: "Reads" },
    ],
    diagramEdges: [
      { from: "primary", to: "rep1", label: "Async WAL" },
      { from: "primary", to: "rep2", label: "Async WAL" },
    ],
    quiz: [
      {
        questionId: "db-1",
        prompt: "What is the primary risk of a poorly chosen shard key?",
        options: [
          "Hotspot partitions overloading a single shard",
          "Faster TLS handshakes",
          "Smaller JSON payloads",
        ],
        correctIndex: 0,
        explanation: "Low-cardinality or monotonic shard keys concentrate traffic onto one shard.",
      },
    ],
  },
  {
    slug: "message-queues",
    title: "Message Queues & Event-Driven Systems",
    category: "distributed",
    summary: "Decoupling producers/consumers, dead-letter queues, idempotency, and backpressure.",
    sections: [
      {
        heading: "Async Buffering & DLQ",
        body: "Queues absorb traffic spikes and retry transient worker failures before routing poison messages to a Dead Letter Queue.",
      },
    ],
    diagramNodes: [
      { id: "prod", label: "Producer API", role: "Publisher" },
      { id: "mq", label: "Message Broker", role: "Queue" },
      { id: "wrk", label: "Worker Pool", role: "Consumer" },
      { id: "dlq", label: "DLQ", role: "Failures" },
    ],
    diagramEdges: [
      { from: "prod", to: "mq", label: "Enqueue" },
      { from: "mq", to: "wrk", label: "Consume" },
      { from: "wrk", to: "dlq", label: "Max Retries" },
    ],
    quiz: [
      {
        questionId: "mq-1",
        prompt: "Why should queue consumers be idempotent?",
        options: [
          "At-least-once delivery can deliver the same message more than once",
          "Queues do not store messages",
          "To disable retries",
        ],
        correctIndex: 0,
        explanation: "Idempotent consumers prevent duplicate side effects under at-least-once delivery.",
      },
    ],
  },
  {
    slug: "distributed-systems",
    title: "CAP Theorem, Rate Limiting & Consensus",
    category: "distributed",
    summary: "Consistency vs availability under partitions, token bucket rate limiting, and leader election.",
    sections: [
      {
        heading: "CAP Trade-offs",
        body: "During network partitions (P), distributed stores choose between linearizable consistency (CP) and high availability (AP).",
      },
    ],
    diagramNodes: [
      { id: "gw", label: "API Gateway", role: "Token Bucket" },
      { id: "n1", label: "Node A (Leader)", role: "Quorum" },
      { id: "n2", label: "Node B", role: "Follower" },
    ],
    diagramEdges: [
      { from: "gw", to: "n1", label: "Rate-Limited" },
      { from: "n1", to: "n2", label: "Raft Log" },
    ],
    quiz: [
      {
        questionId: "ds-1",
        prompt: "Which rate-limiting algorithm allows controlled bursts while enforcing a steady average rate?",
        options: ["Token Bucket", "Bubble Sort", "Sticky Sessions"],
        correctIndex: 0,
        explanation: "Token Bucket accumulates tokens up to bucket capacity, permitting short bursts.",
      },
    ],
  },
  {
    slug: "microservices",
    title: "Microservices & Real-World Case Studies",
    category: "case-studies",
    summary: "Service boundaries, circuit breakers, API gateways, and URL shortener / chat architecture.",
    sections: [
      {
        heading: "Resilience Patterns",
        body: "Use timeouts, bounded retries with jitter, and circuit breakers to prevent cascading failures across services.",
      },
    ],
    diagramNodes: [
      { id: "gw", label: "API Gateway", role: "Auth & Routing" },
      { id: "svc1", label: "Auth Service", role: "Identity" },
      { id: "svc2", label: "Code Runner", role: "Isolated Sandbox" },
    ],
    diagramEdges: [
      { from: "gw", to: "svc1", label: "JWT Verify" },
      { from: "gw", to: "svc2", label: "Circuit Breaker" },
    ],
    quiz: [
      {
        questionId: "ms-1",
        prompt: "What does a Circuit Breaker do when a downstream service repeatedly fails?",
        options: [
          "Fails fast for a cooldown window so downstream can recover",
          "Retries infinitely with zero delay",
          "Deletes the database",
        ],
        correctIndex: 0,
        explanation: "Opening the circuit fails fast and protects both caller threads and struggling dependencies.",
      },
    ],
  },
];

export const ensureSystemDesignSeeded = async () => {
  for (const mod of SEED_MODULES) {
    await SystemDesignModule.updateOne(
      { slug: mod.slug },
      { $setOnInsert: mod },
      { upsert: true },
    );
  }
};

export const listSystemDesignModules = async (ownerId) => {
  await ensureSystemDesignSeeded();
  const [modules, progressDocs] = await Promise.all([
    SystemDesignModule.find({}).select("-quiz.correctIndex").lean(),
    SystemDesignProgress.find({ ownerId }).lean(),
  ]);
  const progMap = new Map(progressDocs.map((p) => [p.slug, p]));
  return modules.map((m) => ({
    ...m,
    progress: progMap.get(m.slug) || {
      completed: false,
      bookmarked: false,
      bestQuizScore: 0,
      totalQuizQuestions: (m.quiz || []).length,
    },
  }));
};

export const getSystemDesignModule = async (ownerId, slug) => {
  await ensureSystemDesignSeeded();
  const mod = await SystemDesignModule.findOne({ slug })
    .select("-quiz.correctIndex")
    .lean();
  if (!mod) {
    throw new AppError("System design module not found", 404, "NOT_FOUND");
  }
  const progress = await SystemDesignProgress.findOne({ ownerId, slug }).lean();
  return {
    ...mod,
    progress: progress || {
      completed: false,
      bookmarked: false,
      bestQuizScore: 0,
      totalQuizQuestions: (mod.quiz || []).length,
    },
  };
};

export const submitSystemDesignQuiz = async (ownerId, slug, answers = {}) => {
  await ensureSystemDesignSeeded();
  const mod = await SystemDesignModule.findOne({ slug }).lean();
  if (!mod) {
    throw new AppError("System design module not found", 404, "NOT_FOUND");
  }
  let score = 0;
  const results = (mod.quiz || []).map((q) => {
    const selected = Number(answers[q.questionId]);
    const correct = selected === q.correctIndex;
    if (correct) score++;
    return {
      questionId: q.questionId,
      correct,
      explanation: q.explanation,
    };
  });
  const total = (mod.quiz || []).length;
  const existing = await SystemDesignProgress.findOne({ ownerId, slug }).lean();
  const bestScore = Math.max(score, existing?.bestQuizScore || 0);

  const progress = await SystemDesignProgress.findOneAndUpdate(
    { ownerId, slug },
    {
      $set: {
        completed: true,
        bestQuizScore: bestScore,
        totalQuizQuestions: total,
        lastAttemptAt: new Date(),
      },
      $setOnInsert: { ownerId, slug },
    },
    { upsert: true, new: true },
  ).lean();

  return { score, total, results, progress };
};

export const toggleSystemDesignBookmark = async (ownerId, slug) => {
  await ensureSystemDesignSeeded();
  const exists = await SystemDesignModule.exists({ slug });
  if (!exists) {
    throw new AppError("System design module not found", 404, "NOT_FOUND");
  }
  const current = await SystemDesignProgress.findOne({ ownerId, slug }).lean();
  const nextBookmarked = !current?.bookmarked;
  return SystemDesignProgress.findOneAndUpdate(
    { ownerId, slug },
    {
      $set: { bookmarked: nextBookmarked },
      $setOnInsert: { ownerId, slug },
    },
    { upsert: true, new: true },
  ).lean();
};
