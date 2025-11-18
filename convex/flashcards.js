import { action, mutation, query } from "./_generated/server.js";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { v } from "convex/values";

const genAI = new GoogleGenerativeAI('AIzaSyASSLbMsq_XfSjwNckkGN_B1vctMkoTpI4');

export const generateFlashcards = action({
  args: {
    topic: v.string(),
    difficulty: v.string(),
    count: v.number(),
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    try {
      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
      
      const prompt = `Generate ${args.count} flashcards about ${args.topic} with ${args.difficulty} difficulty level.
      
      Format the response as a JSON array where each flashcard has:
      - question: A clear, concise question
      - answer: A comprehensive answer
      
      For ${args.difficulty} difficulty:
      - Easy: Basic concepts and definitions
      - Medium: Application and understanding questions
      - Hard: Complex analysis and synthesis questions
      
      Return only the JSON array, no additional text. Example format:
      [{"question": "What is...?", "answer": "..."}]`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      let text = response.text();
      
      // Clean up the response to extract just the JSON array
      text = text.replace(/```json/g, '').replace(/```/g, '').trim();
      
      let flashcards;
      try {
        flashcards = JSON.parse(text);
      } catch (parseError) {
        // If JSON parsing fails, try to extract JSON from the text
        const jsonMatch = text.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          flashcards = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error("Failed to parse AI response");
        }
      }

      // Validate flashcards structure
      if (!Array.isArray(flashcards) || flashcards.length === 0) {
        throw new Error("Invalid flashcards format");
      }

      // Save to database
      const flashcardId = await ctx.runMutation("flashcards:saveFlashcards", {
        topic: args.topic,
        difficulty: args.difficulty,
        cards: flashcards,
        createdBy: args.createdBy,
        createdAt: Date.now(),
      });

      return {
        success: true,
        flashcardId,
        cards: flashcards,
      };
    } catch (error) {
      console.error("Error generating flashcards:", error);
      throw new Error("Failed to generate flashcards: " + error.message);
    }
  },
});

export const saveFlashcards = mutation({
  args: {
    topic: v.string(),
    difficulty: v.string(),
    cards: v.array(v.object({
      question: v.string(),
      answer: v.string(),
    })),
    createdBy: v.string(),
    createdAt: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("flashcards", args);
  },
});

export const getFlashcards = query({
  args: {
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("flashcards")
      .filter((q) => q.eq(q.field("createdBy"), args.createdBy))
      .order("desc")
      .collect();
  },
});

export const getFlashcardById = query({
  args: {
    flashcardId: v.id("flashcards"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.flashcardId);
  },
});

// Generate flashcards from PDF content
export const generateFlashcardsFromPdf = action({
  args: {
    fileId: v.string(),
    fileName: v.string(),
    difficulty: v.string(),
    count: v.number(),
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    try {
      // Get document vectors for the PDF
      const documents = await ctx.runQuery("studySpace:getDocumentVectors", {
        fileId: args.fileId
      });
      
      if (!documents || documents.length === 0) {
        throw new Error("PDF content not found. Please ensure the document has been processed.");
      }

      // Combine all document texts for context
      const documentContent = documents.map(doc => doc.text).join('\n\n');
      
      const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-exp" });
      
      const prompt = `Generate ${args.count} flashcards based on the following PDF document content with ${args.difficulty} difficulty level.

DOCUMENT CONTENT:
${documentContent}

Create flashcards that cover the most important concepts, facts, and information from this document.

For ${args.difficulty} difficulty:
- Easy: Basic facts, definitions, and key concepts from the document
- Medium: Understanding, application, and connections between concepts
- Hard: Complex analysis, synthesis, and critical thinking about the material

Format the response as a JSON array where each flashcard has:
- question: A clear, concise question based on the document content
- answer: A comprehensive answer derived from the document

Return only the JSON array, no additional text. Example format:
[{"question": "What is...?", "answer": "..."}]`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      let text = response.text();
      
      // Clean up the response to extract just the JSON array
      text = text.replace(/```json/g, '').replace(/```/g, '').trim();
      
      let flashcards;
      try {
        flashcards = JSON.parse(text);
      } catch (parseError) {
        // If JSON parsing fails, try to extract JSON from the text
        const jsonMatch = text.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          flashcards = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error("Failed to parse AI response");
        }
      }

      // Validate flashcards structure
      if (!Array.isArray(flashcards) || flashcards.length === 0) {
        throw new Error("Invalid flashcards format");
      }

      // Save to database with PDF filename as topic
      const flashcardId = await ctx.runMutation("flashcards:saveFlashcards", {
        topic: `${args.fileName} (PDF)`,
        difficulty: args.difficulty,
        cards: flashcards,
        createdBy: args.createdBy,
        createdAt: Date.now(),
      });

      return {
        success: true,
        flashcardId,
        cards: flashcards,
      };
    } catch (error) {
      console.error("Error generating flashcards from PDF:", error);
      throw new Error("Failed to generate flashcards from PDF: " + error.message);
    }
  },
});
