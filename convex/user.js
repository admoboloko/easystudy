import { mutation } from "./_generated/server";
import { v } from "convex/values";


export const createUser = mutation({
    args: {
        email: v.string(),
        userName: v.string(),
        imageUrl: v.string(),
    },
    handler:  async (ctx, args) => {
        // const { email, userName, imageUrl } = args;

        //if user exists, update the user
        const user = await ctx.db.query('users').filter((q) => q.eq(q.field('email'), args.email)).collect();


        if(user?.length==0){
        //if user does not exist, create a new user
        await ctx.db.insert('users', {
            email: args.email,
            userName: args.userName,
            imageUrl: args.imageUrl,
        })
        return 'Inserted New User...';
        }
        return 'User Already Exists...';
    }
})