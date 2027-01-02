# Prioritize view TODO

The prioritize view is the only way to get more posts into your reading list. It should be fast to set the priority. Right now it _is_ fast, but there are times when I wish I could mark it done because I've already read it. Maybe "Already read it" should be an option. I'm also not sure how important having a "mediocre" priority is. "high" and "low" might be enough.

- try out high/low, no mediocre. Current mediocre gets migrated to low.
- add a "already read" option (down, probably)

## Snooze

I'm not sure if this is just a priority thing, or if it could be on the home page too.

I don't think it should be on the home page. There's already a way to remove it from the home page (remove the priority), that we can just make more obvious (call it "back to inbox" or something).

The purpose of this button is to be able to delay making a decision / adding it to your reading list right now. You'd want to do that if, for example, you have a bunch of new posts that you want to look at and only click high for, I guess.

...I don't know. It doesn't seem important. You can just mark all of those "low" and then filter them out (once we have home page filters).

### Should it be on the home page?

A snooze in the actions of a home page would work, but what would it do? It could
- remove the priority and snooze, so it's in the same state as it would have been if you had clicked snooze on the priority screen
- keep the priority, but hide it from the home screen. This could be useful for people who want their feed to be empty, like with Inbox.

Having a snooze that essentially works as if you had clicked snooze on the priority seems like the right thing to do. The only difference is that it removes the priority, which is obviously not _that_ high if you don't want to read it right now. On the other hand, you could just be using this to clear your home screen. I don't think I want to support the "try to clear your home screen" flow explicitly. You can always just remove the priority and then re-prioritize later. Snooze is more for when you don't want to make a decision right now, but still see later posts.


