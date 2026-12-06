import {
  addMessage,
  createArtifact,
  createNotebook,
  createSourceWithChunks,
} from "./db";
import { buildQuickSummary } from "./parser";
import { chunkDocument } from "./rag";
import type {
  AudioScriptData,
  FlashcardsData,
  MindMapData,
  Notebook,
  PresentationData,
  QuizData,
} from "./types";

const DEMO_SOURCES = [
  {
    title: "Lecture 04 — Backpropagation & Gradient Descent",
    type: "markdown" as const,
    content: `# Backpropagation & Gradient Descent

## 1. Optimization Objective
Supervised neural networks learn by minimizing an empirical loss function L(theta) over a training dataset {(x_i, y_i)}. For regression tasks, Mean Squared Error (MSE) is standard; for multi-class classification, Cross-Entropy Loss is paired with a Softmax output layer because its gradient with respect to logits simplifies cleanly to (y_hat - y).

## 2. Gradient Descent Variants
- **Batch Gradient Descent** computes exact gradients over the entire dataset per step: stable convergence, but computationally prohibitive for millions of examples.
- **Stochastic Gradient Descent (SGD)** updates parameters after each single example: fast and noisy, which can help escape shallow local minima.
- **Mini-Batch SGD** (typically batch sizes 32–512) balances hardware parallelism on GPUs with regularizing gradient noise.
- **Adam (Adaptive Moment Estimation)** maintains exponentially decaying averages of both first moments (momentum, m_t) and second moments (uncentered variance, v_t), with bias correction terms for early steps. Default hyperparameters: beta_1 = 0.9, beta_2 = 0.999, epsilon = 1e-8.

## 3. The Chain Rule & Backpropagation
Backpropagation is reverse-mode automatic differentiation applied to a computational graph.
1. **Forward Pass**: Compute and cache intermediate activations a^(l) = sigma(z^(l)) where z^(l) = W^(l) a^(l-1) + b^(l).
2. **Backward Pass**: Propagate error signals delta^(l) = dL/dz^(l) backward from output layer L to layer 1 using the chain rule: delta^(l) = ((W^(l+1))^T delta^(l+1)) * sigma'(z^(l)).
3. **Parameter Gradients**: dL/dW^(l) = delta^(l) (a^(l-1))^T and dL/db^(l) = delta^(l).

## 4. Vanishing and Exploding Gradients
Deep networks using saturating activations like sigmoid (max derivative 0.25) multiply small derivatives across layers, causing early-layer gradients to shrink exponentially toward zero (vanishing gradients). Solutions include:
- **ReLU / GELU activations** whose positive-region derivative does not saturate.
- **Residual (Skip) Connections** (y = F(x) + x) creating an unimpeded gradient highway.
- **He / Xavier Initialization** preserving activation and gradient variance across layers.
- **Gradient Clipping** (capping the L2 norm of gradients) to tame exploding gradients.`,
  },
  {
    title: "Lecture 07 — Attention Mechanisms & Transformers",
    type: "markdown" as const,
    content: `# Attention Mechanisms & Transformers

## 1. Why Transformers Replaced RNNs
Recurrent Neural Networks (LSTMs and GRUs) process tokens sequentially, creating two major bottlenecks:
1. **No parallelization across sequence length** during training, limiting scalability on modern GPUs/TPUs.
2. **Information bottleneck over long distances**: gradients and hidden states degrade as token distance grows.
The Transformer architecture ("Attention Is All You Need", Vaswani et al., 2017) removes recurrence completely, relying purely on self-attention and position-wise feed-forward networks.

## 2. Scaled Dot-Product Attention
Each input token embedding is projected into three learned vectors: Query (Q), Key (K), and Value (V).
Attention weights are computed as:
Attention(Q, K, V) = softmax((Q K^T) / sqrt(d_k)) V

Why divide by sqrt(d_k)? For large key dimension d_k, dot products grow in magnitude, pushing softmax into regions with near-zero gradients. Scaling by 1/sqrt(d_k) keeps variance near 1.

## 3. Multi-Head Attention & Positional Encoding
- **Multi-Head Attention** runs h parallel attention heads in lower-dimensional subspaces (d_k = d_model / h), letting the model jointly attend to syntactic relations, coreference, and semantic context in different positions.
- **Positional Encoding**: Because self-attention is permutation-equivariant, Transformers inject token order via sinusoidal encodings, learned positional embeddings, or modern Rotary Position Embeddings (RoPE).

## 4. Complexity & Retrieval-Augmented Generation (RAG)
Standard self-attention scales quadratically O(n^2) in sequence length n. To ground Large Language Models in large private document collections without retraining weights, **Retrieval-Augmented Generation (RAG)** chunks documents, retrieves the top-k relevant passages using lexical (BM25) and/or dense vector similarity, and injects them into the prompt context so the model produces verifiable, citation-backed answers.`,
  },
  {
    title: "Study Notes — Generalization, Regularization & Evaluation",
    type: "markdown" as const,
    content: `# Generalization, Regularization & Evaluation

## 1. Bias-Variance Tradeoff
- **High Bias (Underfitting)**: Model is too simple to capture underlying patterns; both training error and validation error are high.
- **High Variance (Overfitting)**: Model memorizes training noise; training error is very low while validation error rises.

## 2. Regularization Techniques
- **L2 Regularization (Weight Decay)**: Adds lambda * ||W||_2^2 to the loss, shrinking large weights smoothly. Decoupled weight decay (AdamW) applies decay directly to weights rather than inside Adam's adaptive denominator.
- **Dropout**: Randomly zeroes a fraction p of activations during training, preventing co-adaptation of neurons and acting like an implicit ensemble. At inference time, activations are scaled (inverted dropout scales during training).
- **Early Stopping**: Monitors validation loss and halts training when validation performance stops improving for a patience window.
- **Data Augmentation**: Artificially expands training diversity via label-preserving transformations (crops, flips, back-translation).

## 3. Evaluation Metrics
- **Precision** = TP / (TP + FP) — Of predicted positives, how many are truly positive?
- **Recall (Sensitivity)** = TP / (TP + FN) — Of actual positives, how many did we catch?
- **F1 Score** = 2 * (Precision * Recall) / (Precision + Recall) — Harmonic mean ideal for imbalanced classes.
- **Cross-Validation (k-Fold)**: Splits data into k folds, training k times so every example serves as validation once, giving a lower-variance generalization estimate.`,
  },
];

export async function seedDemoNotebook(): Promise<Notebook> {
  const nb = await createNotebook({
    title: "CS 301 — Deep Learning & RAG Foundations",
    description:
      "Interactive demo notebook with 3 study lectures + sample Quiz, Flashcards, Mind Map, Slide Deck, and Audio Overview.",
    emoji: "🧠",
  });

  const createdSourceIds: string[] = [];

  for (const src of DEMO_SOURCES) {
    const chunks = chunkDocument(src.content);
    const created = await createSourceWithChunks({
      notebookId: nb.id,
      title: src.title,
      type: src.type,
      content: src.content,
      summary: buildQuickSummary(src.content),
      chunks,
    });
    createdSourceIds.push(created.id);
  }

  // Welcome sample assistant message
  await addMessage({
    notebookId: nb.id,
    role: "assistant",
    content:
      "Welcome to **NeonBook**! I've indexed **3 study documents** covering Backpropagation, Transformers & RAG, and Generalization/Regularization.\n\nTry asking a question below (toggle **Web Search** on whenever you want Claude to pull extra online papers or tutorials), click any source on the left to inspect its RAG chunks, or open the pre-built **Quiz**, **Flashcards**, **Mind Map**, **Slide Deck**, and **Audio Overview** in the Studio panel on the right!",
  });

  // Pre-built Mind Map
  const sampleMindMap: MindMapData = {
    title: "Deep Learning & RAG Concept Map",
    root: {
      id: "root",
      label: "Deep Learning & RAG",
      summary:
        "Core mathematical, architectural, and evaluation pillars for training neural networks and grounding LLMs with Retrieval-Augmented Generation.",
      children: [
        {
          id: "opt",
          label: "Optimization & Backprop",
          summary:
            "How neural networks compute gradients via reverse-mode autodiff and update weights.",
          sourceTitle: "Lecture 04 — Backpropagation & Gradient Descent",
          children: [
            {
              id: "opt_adam",
              label: "SGD & Adam",
              summary:
                "Mini-batch SGD adds regularizing noise; Adam adapts learning rates with first (momentum) and second (variance) moments.",
              sourceTitle: "Lecture 04 — Backpropagation & Gradient Descent",
            },
            {
              id: "opt_chain",
              label: "Chain Rule Passes",
              summary:
                "Forward pass caches activations; backward pass propagates error signals delta^(l) layer-by-layer.",
              sourceTitle: "Lecture 04 — Backpropagation & Gradient Descent",
            },
            {
              id: "opt_vanish",
              label: "Vanishing Gradients",
              summary:
                "Mitigated by ReLU/GELU activations, Residual skip connections, Xavier/He init, and gradient clipping.",
              sourceTitle: "Lecture 04 — Backpropagation & Gradient Descent",
            },
          ],
        },
        {
          id: "trans",
          label: "Transformers & Attention",
          summary:
            "Parallelizable sequence modeling powered by scaled dot-product self-attention.",
          sourceTitle: "Lecture 07 — Attention Mechanisms & Transformers",
          children: [
            {
              id: "trans_qkv",
              label: "Scaled Dot-Product (Q, K, V)",
              summary:
                "Dividing QK^T by sqrt(d_k) keeps variance stable and prevents softmax saturation.",
              sourceTitle: "Lecture 07 — Attention Mechanisms & Transformers",
            },
            {
              id: "trans_mha",
              label: "Multi-Head & Positional",
              summary:
                "Parallel heads capture diverse syntactic/semantic links; RoPE or sinusoidal encodings inject token order.",
              sourceTitle: "Lecture 07 — Attention Mechanisms & Transformers",
            },
            {
              id: "trans_rag",
              label: "Hybrid RAG Grounding",
              summary:
                "Chunks private documents and retrieves top-k passages via BM25 + vector similarity for cited LLM answers.",
              sourceTitle: "Lecture 07 — Attention Mechanisms & Transformers",
            },
          ],
        },
        {
          id: "gen",
          label: "Generalization & Eval",
          summary:
            "Preventing overfitting and rigorously measuring model performance on unseen data.",
          sourceTitle: "Study Notes — Generalization, Regularization & Evaluation",
          children: [
            {
              id: "gen_bv",
              label: "Bias vs Variance",
              summary:
                "High bias underfits (high train & val error); high variance overfits (low train, high val error).",
              sourceTitle:
                "Study Notes — Generalization, Regularization & Evaluation",
            },
            {
              id: "gen_reg",
              label: "AdamW & Dropout",
              summary:
                "Decoupled L2 weight decay shrinks weights smoothly; Dropout randomly zeroes neurons as an implicit ensemble.",
              sourceTitle:
                "Study Notes — Generalization, Regularization & Evaluation",
            },
            {
              id: "gen_metrics",
              label: "Precision, Recall & F1",
              summary:
                "F1 is the harmonic mean of Precision and Recall, ideal for imbalanced datasets alongside k-fold CV.",
              sourceTitle:
                "Study Notes — Generalization, Regularization & Evaluation",
            },
          ],
        },
      ],
    },
  };

  await createArtifact({
    notebookId: nb.id,
    type: "mindmap",
    title: sampleMindMap.title,
    data: sampleMindMap,
    sourceIds: createdSourceIds,
  });

  // Pre-built Quiz
  const sampleQuiz: QuizData = {
    title: "CS 301 Midterm Readiness Quiz",
    description:
      "5-question diagnostic covering Backpropagation, Scaled Dot-Product Attention, and Regularization.",
    questions: [
      {
        id: "q1",
        type: "mcq",
        question:
          "Why does Scaled Dot-Product Attention divide QK^T by sqrt(d_k) before applying softmax?",
        options: [
          "To reduce the computational complexity from O(n^2) to O(n log n)",
          "To prevent large dot products from pushing softmax into regions with tiny gradients",
          "To inject token position information into the attention matrix",
          "To ensure attention weights sum to zero instead of one",
        ],
        correctAnswer:
          "To prevent large dot products from pushing softmax into regions with tiny gradients",
        explanation:
          "When d_k is large, dot products grow in magnitude and variance, driving softmax outputs toward 0 or 1 where gradients nearly vanish. Scaling by 1/sqrt(d_k) normalizes variance back near 1.",
        sourceTitle: "Lecture 07 — Attention Mechanisms & Transformers",
        difficulty: "medium",
      },
      {
        id: "q2",
        type: "mcq",
        question:
          "Which combination of techniques directly addresses the vanishing gradient problem in deep networks?",
        options: [
          "Sigmoid activations and larger batch sizes",
          "ReLU/GELU activations and residual skip connections",
          "Higher dropout probability and lower k-fold count",
          "Removing positional encodings and bias terms",
        ],
        correctAnswer: "ReLU/GELU activations and residual skip connections",
        explanation:
          "ReLU/GELU avoid saturating positive derivatives (unlike sigmoid's 0.25 max), and residual connections (y = F(x) + x) create a direct gradient highway across layers.",
        sourceTitle: "Lecture 04 — Backpropagation & Gradient Descent",
        difficulty: "easy",
      },
      {
        id: "q3",
        type: "true_false",
        question:
          "True or False: Self-attention layers naturally know the sequential order of tokens without positional encodings.",
        options: ["True", "False"],
        correctAnswer: "False",
        explanation:
          "Self-attention is permutation-equivariant, so Transformers require sinusoidal encodings, learned embeddings, or RoPE to know token order.",
        sourceTitle: "Lecture 07 — Attention Mechanisms & Transformers",
        difficulty: "easy",
      },
      {
        id: "q4",
        type: "mcq",
        question:
          "Your model achieves 99.2% training accuracy but only 71.5% validation accuracy. What is this diagnosing, and which remedy fits best?",
        options: [
          "High bias (underfitting) — decrease regularization",
          "High variance (overfitting) — apply Dropout, AdamW weight decay, or data augmentation",
          "Exploding gradients — replace ReLU with Sigmoid",
          "Class imbalance — switch from Cross-Entropy to MSE",
        ],
        correctAnswer:
          "High variance (overfitting) — apply Dropout, AdamW weight decay, or data augmentation",
        explanation:
          "A large gap between very low training error and high validation error is classic overfitting (high variance), mitigated by Dropout, weight decay, early stopping, or data augmentation.",
        sourceTitle: "Study Notes — Generalization, Regularization & Evaluation",
        difficulty: "medium",
      },
      {
        id: "q5",
        type: "mcq",
        question:
          "How does AdamW differ from standard Adam with L2 regularization?",
        options: [
          "AdamW removes momentum entirely",
          "AdamW applies weight decay directly to parameters decoupled from Adam's adaptive denominator",
          "AdamW only works on Recurrent Neural Networks",
          "AdamW replaces the forward pass with BM25 retrieval",
        ],
        correctAnswer:
          "AdamW applies weight decay directly to parameters decoupled from Adam's adaptive denominator",
        explanation:
          "Decoupled weight decay (AdamW) applies shrinkage directly to the weights rather than mixing L2 penalty terms into Adam's adaptive gradient moments.",
        sourceTitle: "Study Notes — Generalization, Regularization & Evaluation",
        difficulty: "hard",
      },
    ],
  };

  await createArtifact({
    notebookId: nb.id,
    type: "quiz",
    title: sampleQuiz.title,
    data: sampleQuiz,
    sourceIds: createdSourceIds,
  });

  // Pre-built Flashcards
  const sampleFlashcards: FlashcardsData = {
    title: "Core Deep Learning Flashcards",
    description: "6 essential active-recall cards from Lectures 4, 7, and Study Notes.",
    cards: [
      {
        id: "fc1",
        front: "What is Backpropagation in one sentence?",
        back: "Reverse-mode automatic differentiation on a computational graph that applies the chain rule backward from the loss to compute parameter gradients.",
        hint: "Think calculus + direction of differentiation.",
        topic: "Backpropagation",
        sourceTitle: "Lecture 04 — Backpropagation & Gradient Descent",
      },
      {
        id: "fc2",
        front: "Write the Scaled Dot-Product Attention formula.",
        back: "Attention(Q, K, V) = softmax((Q K^T) / sqrt(d_k)) V",
        hint: "Queries, Keys, Values + a square-root scaling factor.",
        topic: "Transformers",
        sourceTitle: "Lecture 07 — Attention Mechanisms & Transformers",
      },
      {
        id: "fc3",
        front: "Why does Sigmoid cause vanishing gradients in deep nets?",
        back: "Its maximum derivative is 0.25 (at x = 0) and approaches 0 in the tails; multiplying many small derivatives across layers shrinks early-layer gradients exponentially.",
        hint: "Recall the peak value of sigma'(x).",
        topic: "Optimization",
        sourceTitle: "Lecture 04 — Backpropagation & Gradient Descent",
      },
      {
        id: "fc4",
        front: "What problem does Retrieval-Augmented Generation (RAG) solve?",
        back: "RAG grounds LLMs in large or private document collections at query time by retrieving relevant chunks (BM25 + vector search) and injecting them as cited context without retraining weights.",
        hint: "Grounding + citations without fine-tuning.",
        topic: "RAG",
        sourceTitle: "Lecture 07 — Attention Mechanisms & Transformers",
      },
      {
        id: "fc5",
        front: "How does Dropout prevent overfitting?",
        back: "It randomly zeroes a fraction p of activations during training, stopping neurons from co-adapting and acting like an implicit ensemble of subnetworks.",
        hint: "Randomly turning off units during training.",
        topic: "Regularization",
        sourceTitle: "Study Notes — Generalization, Regularization & Evaluation",
      },
      {
        id: "fc6",
        front: "Precision vs. Recall vs. F1 Score?",
        back: "Precision = TP/(TP+FP) (purity of positive predictions); Recall = TP/(TP+FN) (coverage of actual positives); F1 is their harmonic mean, ideal for imbalanced classes.",
        hint: "False Positives vs False Negatives.",
        topic: "Evaluation",
        sourceTitle: "Study Notes — Generalization, Regularization & Evaluation",
      },
    ],
  };

  await createArtifact({
    notebookId: nb.id,
    type: "flashcards",
    title: sampleFlashcards.title,
    data: sampleFlashcards,
    sourceIds: createdSourceIds,
  });

  // Pre-built Presentation Deck
  const sampleDeck: PresentationData = {
    title: "Modern Deep Learning & RAG",
    subtitle: "From Backpropagation to Grounded Transformers — CS 301 Summary",
    themeColor: "#06b6d4",
    slides: [
      {
        slideNumber: 1,
        layout: "title",
        title: "Modern Deep Learning & RAG",
        subtitle: "Optimization, Transformers, and Generalization in 5 Slides",
        bullets: ["CS 301 Study Presentation", "Generated in NeonBook Studio"],
        speakerNotes:
          "Welcome everyone! Today we connect three foundational pillars of modern AI: how neural networks learn via backpropagation, why Transformers dominate sequence modeling, and how we ensure models generalize reliably.",
      },
      {
        slideNumber: 2,
        layout: "bullets",
        title: "Training Networks with Backpropagation",
        subtitle: "Reverse-mode autodiff + adaptive optimizers",
        bullets: [
          "Forward pass caches activations; backward pass propagates chain-rule error signals",
          "Mini-batch SGD and Adam balance GPU speed with stable convergence",
          "ReLU/GELU and skip connections prevent vanishing gradients in deep stacks",
        ],
        callout: "Cross-Entropy + Softmax gives a clean logit gradient: (y_hat - y)",
        speakerNotes:
          "Backpropagation isn't magic—it's efficient reverse-mode chain rule. Pairing it with Adam and residual skip connections lets us train networks dozens or hundreds of layers deep.",
        visualHint: "Computational graph showing forward arrows in cyan and backward gradient arrows in violet.",
      },
      {
        slideNumber: 3,
        layout: "two_column",
        title: "RNNs vs. Transformer Self-Attention",
        subtitle: "Why Attention Is All You Need",
        bullets: [
          "RNNs process tokens one-by-one (no parallelization)",
          "Long-range dependencies fade across hidden states",
          "Hard to scale to massive corpora",
        ],
        rightBullets: [
          "Self-attention connects all token pairs directly in parallel",
          "Scaled dot-product divides by sqrt(d_k) for stable softmax",
          "Multi-head attention + RoPE capture rich structure",
        ],
        speakerNotes:
          "Comparing RNNs and Transformers side by side shows why Transformers unlocked modern LLMs: full training parallelism and direct long-range attention paths.",
      },
      {
        slideNumber: 4,
        layout: "quote",
        title: "Grounding LLMs with Hybrid RAG",
        subtitle: "Reliable answers from your own study library",
        bullets: [
          "Chunk documents along semantic boundaries with overlap",
          "Combine BM25 lexical matching + vector similarity + MMR diversity",
          "Inject top passages so Claude answers with verifiable inline citations",
        ],
        callout:
          "RAG turns a general LLM into a source-grounded research partner—without retraining a single weight.",
        speakerNotes:
          "Because standard attention is quadratic and weights go stale, Retrieval-Augmented Generation dynamically retrieves the exact passages needed for each student question.",
      },
      {
        slideNumber: 5,
        layout: "summary",
        title: "Key Takeaways for Exam Day",
        subtitle: "Balance bias, variance, and metric selection",
        bullets: [
          "Diagnose overfitting (high variance) via train vs. validation gap",
          "Apply AdamW weight decay, Dropout, Early Stopping, and Augmentation",
          "Use F1 Score + k-Fold Cross-Validation when classes are imbalanced",
        ],
        callout: "Next step: Drill the 6 flashcards and pass the 5-question quiz!",
        speakerNotes:
          "To wrap up: always verify generalization on held-out validation folds, pick regularization matched to your variance gap, and measure F1 when classes are skewed.",
      },
    ],
  };

  await createArtifact({
    notebookId: nb.id,
    type: "presentation",
    title: sampleDeck.title,
    data: sampleDeck,
    sourceIds: createdSourceIds,
  });

  // Pre-built Audio Overview Script
  const sampleAudio: AudioScriptData = {
    title: "Deep Dive: How Neural Nets Learn & Stay Grounded",
    durationEstimate: "2 min",
    segments: [
      {
        speaker: "Alex",
        text: "Welcome back to NeonBook Deep Dive! Today we are unpacking your CS 301 notes—connecting backpropagation, Transformers, and how RAG keeps AI grounded.",
      },
      {
        speaker: "Sam",
        text: "Yeah, and what I love about these three lectures together is that they tell one continuous story: how a network learns from mistakes, how it reads context in parallel, and how we stop it from memorizing noise.",
      },
      {
        speaker: "Alex",
        text: "Let's start with that classic exam trap: why do we divide by the square root of d_k inside Transformer attention?",
      },
      {
        speaker: "Sam",
        text: "Great question! When your key vectors have many dimensions, dot products get huge. Huge numbers push softmax to extreme 0s and 1s where gradients flatten out—just like vanishing gradients in old sigmoid networks!",
      },
      {
        speaker: "Alex",
        text: "Oh, so scaling by one over root d_k is basically keeping the softmax temperature healthy so gradients still flow during backpropagation!",
      },
      {
        speaker: "Sam",
        text: "Spot on. And then RAG takes that Transformer and pairs it with hybrid search—BM25 plus vector similarity—so every answer points right back to your lecture notes instead of guessing.",
      },
    ],
  };

  await createArtifact({
    notebookId: nb.id,
    type: "audio_script",
    title: sampleAudio.title,
    data: sampleAudio,
    sourceIds: createdSourceIds,
  });

  return nb;
}
