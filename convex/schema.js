import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
    users: defineTable({
        userName: v.string(),
        email: v.string(),
        imageUrl: v.string(),
    }),

    pdfFiles:defineTable({
        fileId:v.string(),
        storageId:v.string(),
        fileName:v.string(),
        fileUrl:v.string(),
        createdBy:v.string()
    }),
    documents: defineTable({
        embedding: v.array(v.number()),
        text: v.string(),
        metadata: v.any(),
      }).vectorIndex("byEmbedding", {
        vectorField: "embedding",
        dimensions: 768,
      }),

    flashcards: defineTable({
        topic: v.string(),
        difficulty: v.string(),
        cards: v.array(v.object({
            question: v.string(),
            answer: v.string(),
        })),
        createdBy: v.string(),
        createdAt: v.number(),
    }),

    quizzes: defineTable({
        fileId: v.string(),
        fileName: v.string(),
        difficulty: v.string(),
        questions: v.array(v.object({
            question: v.string(),
            options: v.array(v.string()),
            correctAnswer: v.string(),
            explanation: v.string(),
        })),
        createdBy: v.string(),
        createdAt: v.number(),
    }),

    exams: defineTable({
        fileId: v.string(),
        fileName: v.string(),
        difficulty: v.string(),
        timeLimit: v.number(),
        questions: v.array(v.object({
            question: v.string(),
            type: v.string(), // "multiple-choice", "multiple-select", "theory"
            options: v.optional(v.array(v.string())), // Optional for theory questions
            correctAnswer: v.optional(v.string()), // Single answer for multiple choice
            correctAnswers: v.optional(v.array(v.string())), // Multiple answers for multiple select
            sampleAnswer: v.optional(v.string()), // Sample answer for theory questions
            explanation: v.string(),
            points: v.optional(v.number()), // Points for this question
        })),
        createdBy: v.string(),
        createdAt: v.number(),
    }),

    chatSessions: defineTable({
        fileId: v.string(),
        fileName: v.string(),
        messages: v.array(v.object({
            id: v.string(),
            role: v.string(), // "user" or "assistant"
            content: v.string(),
            timestamp: v.number(),
        })),
        createdBy: v.string(),
        createdAt: v.number(),
        updatedAt: v.number(),
    }),
})