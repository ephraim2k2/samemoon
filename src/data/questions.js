// Guess me: [question, option, option, option, option]
const GUESS = `Our first full day back together starts with…|Sleeping in, tangled up|A big breakfast out|A long walk and talking|Going somewhere new
When I'm stressed I mostly want…|To be listened to|Advice and a plan|A distraction that makes me laugh|Some quiet space
The text from you that makes my day is…|A good morning message|A random photo of your day|A voice note|Something flirty
My dream trip with you is…|A beach and nothing to do|A city full of food|Mountains and fresh air|A road trip with no plan
The thing I miss most when we're apart is…|Hugs|Your face across the table|Doing boring errands together|Falling asleep next to you
My love language is closest to…|Kind words|Time together|Thoughtful gifts|Touch
A perfect call with you is…|Long and deep|Silly and full of jokes|Quiet while we do our own things|Watching something together
If you surprised me, I'd love…|Food delivered to my door|A handwritten letter|A surprise visit|A playlist you made
When we disagree, I need…|To talk it out right away|Time to cool off first|Reassurance that we're okay|A joke to break the tension
My comfort food is…|Something home cooked|Something sweet|Something fried|Something spicy
I feel most loved when you…|Remember small details|Make time even when busy|Tell me you're proud of me|Get excited to see me
My ideal Saturday night is…|In bed with a film|Dinner somewhere nice|Out dancing|Friends over
The first thing I'd save in a power cut is…|My phone battery|Snacks|My sleep|The mood, with candles
In our future home I care most about…|A great kitchen|A cosy bedroom|Outdoor space|A corner that's just mine
When I'm quiet on a call it usually means…|I'm tired|I'm thinking|I'm missing you|Something is bothering me
My hidden talent would be…|Cooking|Singing|Fixing things|Making people laugh
The gift I'd choose is…|Something to wear that smells like you|Tickets to an experience|Something useful|Something that shows our memories
I'm most likely to cry at…|A sad film|A sweet message|An airport goodbye|Frustration
If money were no issue today I'd…|Fly straight to you|Treat my family|Start my own thing|Sleep, then shop
What I'd want on our anniversary is…|A fancy night out|A homemade evening|A little adventure|Just uninterrupted time
My texting style when I'm into it is…|Paragraphs|Many tiny messages|Memes and stickers|Voice notes
The chore I'd happily hand to you is…|Dishes|Laundry|Cooking|Cleaning
I'm at my best…|Early morning|Midday|Evening|Very late at night
The compliment I like most is about…|How I look|How smart I am|How kind I am|How hard I work
On a bad day, the best thing you can send is…|A funny video|A calm voice note|Food|A photo of you smiling`;

// Truths & Dares with mood tags: sweet | deep | flirty
const TRUTH_TAGGED = [
  // Sweet
  { mood: 'sweet', text: 'What did you think of me the very first time we talked?' },
  { mood: 'sweet', text: "What's a moment with us you replay in your head?" },
  { mood: 'sweet', text: "What's one thing I do that always makes you smile?" },
  { mood: 'sweet', text: "What's a habit of mine you secretly find adorable?" },
  { mood: 'sweet', text: 'What are you proudest of me for?' },
  { mood: 'sweet', text: 'What song makes you think of me, and why?' },
  { mood: 'sweet', text: 'Which memory of us would you live again?' },
  // Deep
  { mood: 'deep', text: "What's something you've wanted to tell me but haven't found the moment for?" },
  { mood: 'deep', text: 'When did you realise this was serious for you?' },
  { mood: 'deep', text: 'What scares you most about the distance?' },
  { mood: 'deep', text: 'When did you last feel jealous, and what did you need?' },
  { mood: 'deep', text: 'Where do you picture us in three years?' },
  { mood: 'deep', text: "What's the best thing you've learned about yourself since we met?" },
  { mood: 'deep', text: "What's something about your day you usually leave out?" },
  // Flirty
  { mood: 'flirty', text: 'What do you miss most about me right now?' },
  { mood: 'flirty', text: 'Describe the day we close the distance. What happens first?' },
  { mood: 'flirty', text: 'What would you like us to try the next time we are together?' },
  { mood: 'flirty', text: 'What outfit or look of mine lives rent-free in your head?' },
  { mood: 'flirty', text: 'If I knocked on your door in ten minutes, what is the first thing you would do?' },
  { mood: 'flirty', text: 'What is a small thing I could do to make you feel closer this week?' },
];

const DARE_TAGGED = [
  // Sweet
  { mood: 'sweet', text: 'Send a voice note saying three things you like about me.' },
  { mood: 'sweet', text: 'Show me the view from your window right now.' },
  { mood: 'sweet', text: 'Write me a four-line poem in two minutes.' },
  { mood: 'sweet', text: 'Draw me from memory and send the picture.' },
  { mood: 'sweet', text: 'Send the last photo that made you laugh.' },
  { mood: 'sweet', text: 'Pick a date for our next video date and plan one detail.' },
  { mood: 'sweet', text: 'Make a three-song playlist for me and say why you chose each.' },
  // Deep
  { mood: 'deep', text: 'Find an object that reminds you of me and explain why.' },
  { mood: 'deep', text: 'Write a 3-sentence note for me to open on a hard day.' },
  { mood: 'deep', text: 'Tell me one thing you admire about how I handle life.' },
  { mood: 'deep', text: 'Describe a quiet Sunday morning in our future home.' },
  { mood: 'deep', text: 'Share a voice note about the moment you missed me most this week.' },
  // Flirty
  { mood: 'flirty', text: 'Send a selfie with the face you make when you miss me.' },
  { mood: 'flirty', text: 'Send me a voice note in your sleepiest, softest voice.' },
  { mood: 'flirty', text: 'Describe our next hug in as much detail as you can.' },
  { mood: 'flirty', text: 'Send me your most flattering compliment, dramatic movie style.' },
  { mood: 'flirty', text: 'Change my contact name to something sweet and send proof.' },
  { mood: 'flirty', text: 'Blow a kiss on video, with full commitment.' },
  { mood: 'flirty', text: 'Write my name somewhere creative and send a photo.' },
  { mood: 'flirty', text: 'Sing me the chorus of any song. Voice note counts.' },
];

const rows = (s) => s.split('\n').map((l) => l.split('|'));

export const MOODS = [
  { id: 'all', label: 'All' },
  { id: 'sweet', label: 'Sweet' },
  { id: 'deep', label: 'Deep' },
  { id: 'flirty', label: 'Flirty' },
];

export const BANK = {
  guess: rows(GUESS),
  truth: TRUTH_TAGGED.map((t) => t.text),
  dare: DARE_TAGGED.map((d) => d.text),
  truthItems: TRUTH_TAGGED,
  dareItems: DARE_TAGGED,
};
