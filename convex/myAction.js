import { ConvexVectorStore } from "@langchain/community/vectorstores/convex";
import { action } from "./_generated/server.js";
// import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
// import { TaskType } from "@langchain/google-genai";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { TaskType } from "@google/generative-ai";
import { v } from "convex/values";
export const ingest = action({
  args: {
    splitText: v.any(),
    fileId: v.string(),

  },
  handler: async (ctx,args) => {
    await ConvexVectorStore.fromTexts(
      args.splitText, //Array
      args.fileId, //String
      new GoogleGenerativeAIEmbeddings({
        apiKey: 'AIzaSyASSLbMsq_XfSjwNckkGN_B1vctMkoTpI4',
        model: "text-embedding-004", //768 dimentions
        taskType: TaskType.RETRIEVAL_DOCUMENT,
        title: "Document title"
      }),
      { ctx }

      
    );
    return 'Successfully embedded the document';
  },
});

export const search = action({
  args: {
    query: v.string(),
    fileId: v.string(),
  },
  handler: async (ctx, args) => {
    const vectorStore = new ConvexVectorStore(
       new GoogleGenerativeAIEmbeddings({
        apiKey: 'AIzaSyASSLbMsq_XfSjwNckkGN_B1vctMkoTpI4',
        model: "text-embedding-004", //768 dimentions
        taskType: TaskType.RETRIEVAL_DOCUMENT,
        title: "Document title"
      }),
       { ctx });

    const resultOne = (await vectorStore.similaritySearch(args.query, 1)).filter(q=>q.metadata.fileId==args.fileId);
    console.log(resultOne);

    return JSON.stringify(resultOne); 
  },
});
