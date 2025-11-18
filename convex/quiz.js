import { action, mutation, query } from "./_generated/server.js";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { v } from "convex/values";

const genAI = new GoogleGenerativeAI('AIzaSyASSLbMsq_XfSjwNckkGN_B1vctMkoTpI4');

// Query to get all PDFs for a user
export const getUserPdfs = query({
  args: {
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("pdfFiles")
      .filter((q) => q.eq(q.field("createdBy"), args.createdBy))
      .collect();
  },
});

// Query to get document vectors for a specific PDF
export const getDocumentVectors = query({
  args: {
    fileId: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("documents")
      .filter((q) => q.eq(q.field("metadata"), args.fileId))
      .collect();
  },
});

// Action to generate quiz questions from PDF content
export const generateQuiz = action({
  args: {
    fileId: v.string(),
    fileName: v.string(),
    difficulty: v.string(),
    questionCount: v.number(),
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    try {
      // Get document vectors for the selected PDF
      const documents = await ctx.runQuery("quiz:getDocumentVectors", {
        fileId: args.fileId,
      });

      if (!documents || documents.length === 0) {
        throw new Error("No content found for this PDF");
      }

      // Combine all document text content
      const combinedText = documents.map(doc => doc.text).join('\n\n');
      
      // Limit text length to avoid token limits (approximately 15000 characters)
      const maxTextLength = 15000;
      const textContent = combinedText.length > maxTextLength 
        ? combinedText.substring(0, maxTextLength) + "..."
        : combinedText;

      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
      
      const prompt = `Based on the following document content, generate ${args.questionCount} ${args.difficulty} difficulty multiple choice quiz questions.

Document Content:
${textContent}

For ${args.difficulty} difficulty:
- Easy: Basic facts, definitions, and simple recall questions
- Medium: Understanding, application, and analysis questions  
- Hard: Critical thinking, synthesis, and complex analysis questions

Format the response as a JSON array where each question has:
- question: The question text
- options: Array of 4 multiple choice options (just the option text, no A/B/C/D labels)
- correctAnswer: The letter of the correct answer (A, B, C, or D)
- explanation: Brief explanation of why the answer is correct

Return only the JSON array, no additional text. Example format:
[{
  "question": "What is...?",
  "options": ["First option text", "Second option text", "Third option text", "Fourth option text"],
  "correctAnswer": "A",
  "explanation": "This is correct because..."
}]`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      let text = response.text();
      
      // Clean up the response to extract just the JSON array
      text = text.replace(/```json/g, '').replace(/```/g, '').trim();
      
      let questions;
      try {
        questions = JSON.parse(text);
      } catch (parseError) {
        // If JSON parsing fails, try to extract JSON from the text
        const jsonMatch = text.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          questions = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error("Failed to parse AI response");
        }
      }

      // Validate questions structure
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error("Invalid quiz format");
      }

      // Save quiz to database
      const quizId = await ctx.runMutation("quiz:saveQuiz", {
        fileId: args.fileId,
        fileName: args.fileName,
        difficulty: args.difficulty,
        questions: questions,
        createdBy: args.createdBy,
        createdAt: Date.now(),
      });

      return {
        success: true,
        quizId,
        questions: questions,
      };
    } catch (error) {
      console.error("Error generating quiz:", error);
      throw new Error("Failed to generate quiz: " + error.message);
    }
  },
});

// Mutation to save quiz to database
export const saveQuiz = mutation({
  args: {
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
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("quizzes", args);
  },
});

// Query to get quizzes for a user
export const getUserQuizzes = query({
  args: {
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("quizzes")
      .filter((q) => q.eq(q.field("createdBy"), args.createdBy))
      .order("desc")
      .collect();
  },
});

// Query to get a specific quiz by ID
export const getQuizById = query({
  args: {
    quizId: v.id("quizzes"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.quizId);
  },
});
