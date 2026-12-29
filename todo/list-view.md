# List View

This is the main view for the feeds. It's easy, technically, but difficult to design a good ux for. This should be completely separate from the Reader view.

I don't see any reason to have a preview of a post, so this can be a full screen page. We want to show the posts someone is most likely to want to see, and also to let them easily assign specific ones to less important labels (like "read later"). In some sense, it should be like google's inbox, where the inbox should be empty most of the time - you either quickly read the email or you snooze it for later.

We want to avoid complex rules, but simple ones should be fine. Again, taking gmail as a template, we can have a search that you can convert into a rule that auto applies labels and removes items from the inbox. This is a bit easier than solving the gmail problem because we don't have to rely on IMAP supporting it.

We can optionally build an algorithm for things you tend to read immediately, vs snooze or relabel without opening, provided we can describe how it works and let you toggle it on/off. Realistically, I don't know how this fits into the "inbox" idea without auto-assigning labels. It could have suggested labels, so it's one click to apply what the algorithm thinks you'd do, or click "no" to not do that and either record or not. Potentially we have a "no, and update" along with "no, but don't update".

So I guess this is the "inbox" view. We'll also have a blog-specific list view that shows everything.

The inbox view is basically the home page, though. It also needs to be able to have quick links to your labels. We may also want to have label suggestions, a merge labels workflow, and other things we can calculate based on what you'd done.

## Inbox ideas

We have a small list of the most recent posts, maybe just the last week. It's important that it _can_ be fully cleared. You label them, and then you can see a list of your prioritized items. Unlabeled items go in a hidden box.

Once you've labeled your recents, you can launch another labeling session with either a few random ones, or a different time scale.

## Labeling ideas

The boring way to label would be to write a label underneath each one. A more exciting way is to have a full screen image of the title, author, etc, and then click different labels. When finished, it goes to the next. We show a progress bar so it doesn't feel infinite.

But _what_ are the labels?

What we actually need are "soon" or "later". It would be better if we could somehow determine what you'd be likely to choose as soon or later so we could suggest it, though. It also might make sense to have different categories, and then we can auto-categorize, and make a prioritization algorithm based on what categories you tend to like. For now, though, we're staying away from algorithms.

So. Maybe an excitement level? There's a balloon you pump up until it represents your excitement and then you pop it to go to the next? Or a fire you grow and then throw a grenade or other explosive object in to go to the next?

I do like the sound of that. Sounds fun anyway. I'm not sure how useful it'll be besides immediate prioritization though. And it could be annoying after a bit. Maybe just clicking on a scale or typing 1-5 is enough?

If we want _real_ labels, I think we need hierarchical ones, so we can fit them all on the page. Like, "nonfiction" -> "science" -> "biology", or something. Then we can tap on categories until it's specific enough, and click done. To do this, I don't know that we can let people just add them willy-nilly.

Alternatively, we could just autocomplete. But I think having a limited set of choices is probably better. Maybe we start with a built in set, but people can change them? They are just limited to a certain amount, like 4 top level ones, then 4 underneath that, and 4 underneath that. Maybe choosing them is a radial menu on phone, and wasd or arrows on keyboard.
