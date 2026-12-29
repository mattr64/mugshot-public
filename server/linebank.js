// The factory set of ready-made lines. Format is explained in public/js/shared/lines.js.
// Everything here is editable in Control room → Jokes.
const list = (s) => s.split('\n').map((l) => l.trim()).filter(Boolean);

export const LINES = {
  headlines: list(`
    Verdict: deserves a sit-down.
    The evidence is overwhelming.
    [coffee] Case closed. Cup incoming.
    We've seen enough.
    No further questions.
    Diagnosis: one booth too many.
    It had to be this.
    [coffee] Trust the process. And the cup.
    Science, loosely speaking.
    Our most confident guess today.
    Prescription: repeat as needed.
    A clear-cut case, frankly.
    You came to the right queue.
    Today's plot needed this.
    Treatment begins immediately.
    Seen it. Solved it. Serving it.
    An easy one, for once.
    The machine has spoken.
    Nobody argue with the robot.
    Approved without a meeting.
    [wide-awake] Alert. Possibly too alert.
    [wide-awake] Who gave you a head start?
    [wide-awake] Fully charged and slightly dangerous.
    [wide-awake] Running ahead of schedule.
    [wide-awake] You've had one already, haven't you?
    [wide-awake] Somebody slept well. Show-off.
    [wide-awake] Battery: suspiciously full.
    [wide-awake] Handle with enthusiasm.
    [coffee steady] Calm. Composed. Coffee-adjacent.
    [steady] Pacing it like a professional.
    [steady] Nicely balanced. Let's not ruin it.
    [steady] Cruising altitude reached.
    [steady] Holding steady. Impressive, honestly.
    [steady] All systems: perfectly reasonable.
    [steady] The calm one in the group chat.
    [flagging] Low battery mode: detected.
    [flagging] One more keynote might do it.
    [flagging] Still standing. Technically.
    [flagging] The slump has entered the building.
    [flagging] Halfway there. Emotionally, anyway.
    [flagging] You've earned a pit stop.
    [flagging] Running on lanyard fumes.
    [flagging] Reinforcements are on the way.
    [sleepy] Open for business. Barely.
    [sleepy] This is a rescue mission.
    [sleepy] Your alarm clock owes you.
    [sleepy] Please do not operate machinery.
    [sleepy] Loading… please wait.
    [sleepy] Buffering, but bravely.
    [coffee sleepy] Emergency cup authorised.
    [sleepy] Mentally, still in bed.
    [sleepy] Rebooting. Do not unplug.
    [beaming] That grin needs a licence.
    [beaming] Who's this happy at a trade show?
    [beaming] Cheerful. Investigate immediately.
    [beaming] Smile detected from space.
    [beaming] Morale: dangerously high.
    [smiling] Polite smile, excellent instincts.
    [smiling] Quietly having a nice time.
    [smiling] Friendly. Approved for seconds.
    [smiling] That's a networking smile.
    [straight-faced] Poker face. Nice try.
    [coffee straight-faced] Serious business. Serious cup.
    [straight-faced] Giving nothing away. Respect.
    [straight-faced] The robot blinked first.
    [straight-faced] Hard to read. Easy to serve.
    [sleepy beaming] Exhausted but delighted.
    [flagging smiling] Tired, but making it look good.
    [wide-awake straight-faced] Focused. Mildly terrifying.
    [hoodie] Dressed for deep work.
    [hoodie] Comfort first. Correct.
    [blazer] Means business. Needs a break.
    [blazer] Dressed for the big slide.
    [tie] Tied up in meetings.
    [lanyard] Lanyard on. Game face on.
    [lanyard] Officially allowed to be tired.
    [hat] Hats off. Well, not literally.
    [glasses] Has read the small print.
    [headphones] Dodging small talk like a pro.
    [bag] How many free pens so far?
    [cup] A cup already? Bold opening.
    [phone] Four hundred unread emails says hello.
    [coat] Just arrived, or planning an escape?
    [scarf] Wrapped up and ready to go.
    [morning] Too early for this many booths.
    [morning] Day one energy, allegedly.
    [afternoon] The post-lunch dip is real.
    [afternoon] Three more booths. You can do it.
    [evening] Nearly home time. Nearly.
    [crowd] You brought witnesses. Brave.
    [crowd] The crowd demands a verdict.
    [espresso] Small cup. Big plans.
    [espresso] Short, sharp, sorted.
    [double-espresso] Two shots. No regrets.
    [double-espresso] Break glass in case of keynote.
    [americano] Long coffee for a long day.
    [americano] No fuss. Just coffee.
    [flat-white] Smooth operator, smooth order.
    [flat-white] Velvet with a backbone.
    [latte] A hug with a handle.
    [latte] Gently does it.
    [cappuccino] Foam first, questions later.
    [cappuccino] Froth is a personality.
    [cortado] Half and half, fully focused.
    [cortado] Compact, capable, caffeinated.
    [mocha] Dessert, but make it work.
    [mocha] Chocolate counts as strategy.
    [iced-latte] Keep cool. Literally.
    [iced-latte] Chill, with ice for emphasis.
    [decaf] You're awake enough, thanks.
    [decaf] All of the ritual, none of the jitters.
    [green-tea] Calm in a cup.
    [green-tea] The sensible choice. Shocking.
    [hot-chocolate] You need a hug in a mug.
    [hot-chocolate] Officially off duty.
    [icecream] One scoop of justice.
    [icecream] The cone has chosen.
    [icecream] Lunch can wait.
    [oracle] The stars are paperwork now.
    [oracle] Your destiny has been filed.
    [oracle] HR has been informed.
    [oracle] It was written. In a spreadsheet.
  `),

  reasons: list(`
    You look like you've heard the word "synergy" at least nine times today.
    We ran the numbers, then ignored them and went with our gut.
    You've walked further today than the floor plan admits.
    Somewhere nearby, a panel discussion is running over. You deserve this more than they do.
    You've got the look of someone who has collected too many leaflets to carry.
    It's free, it's quick, and nobody will try to scan your badge.
    You've survived at least one demo that "usually works". Please, take a moment.
    [coffee] We considered a twelve-slide explanation, then decided to just make you the drink.
    Your feet have filed a complaint, and we're settling out of court.
    You stood still for two whole seconds. At a trade show, that's practically a holiday.
    The queue for the good stand is forty minutes. This one comes with one {pick}.
    Every great decision today starts with one {pick}. Some of the bad ones too.
    Our single photo suggests one {pick}. Our lawyers suggest we call that a guess.
    Nobody here will ask what you do. They'll just hand you one {pick}.
    You have the air of someone who knows where the quiet seats are.
    You looked at the camera as if it owed you something. It does.
    This is the only stand today that won't follow up by email.
    There's a fifty-page whitepaper on this. We'd rather give you one {pick}.
    You came, you saw, you politely declined a tote bag.
    You've nodded through enough buzzwords to qualify for this automatically.
    [wide-awake] Those eyes are fully open, which is more than we can say for most of hall three.
    [wide-awake] You look ready to visit every stand twice. We'd like to support that, carefully.
    [coffee wide-awake] That level of alertness is either talent or your third cup.
    [wide-awake] You're the most awake person in this queue, and it's making the robot nervous.
    [wide-awake] You're bright-eyed, upright and clearly skipped the keynote.
    [wide-awake] You have opening-hour energy, whatever the clock says.
    [wide-awake] You look like you read the whole agenda and have follow-up questions.
    [wide-awake] Someone this alert could chair a meeting. Please don't.
    [steady] You're pacing yourself beautifully, so let's not add any drama.
    [steady] Calm eyes, easy stance. You've clearly done one of these before.
    [steady] You look like the person who remembered to bring a charger.
    [steady] Nothing about you says emergency. This is maintenance, not rescue.
    [steady] You look perfectly fine, which is suspicious by this point in a trade show.
    [coffee steady] You've found the rhythm: one stand, one chat, one cup.
    [steady] You seem to have the day under control. We'd hate to interfere.
    [steady] Sensible energy detected. We've matched it with something equally well-behaved.
    [flagging] There's still a spark there. It just needs a little help from the kitchen.
    [flagging] Your face says "fascinating". Your eyes say "is there a chair?"
    [flagging] You're one panel discussion away from lying down behind a banner.
    [flagging] You've reached the part of the day where every stand looks the same.
    [flagging] We spotted a yawn being very professionally hidden.
    [flagging] You've got about two more conversations left in the tank. Let's make it four.
    [flagging] You're running on goodwill and free mints. Time for an upgrade.
    [flagging] That's the look of someone who said "just one more hall".
    [sleepy] Your eyes are open, but only on a technicality.
    [sleepy] Your lanyard is at the trade show. Your mind is still under the duvet.
    [sleepy] We've seen phones on one percent with more confidence.
    [sleepy] You're held upright by a lanyard and good manners.
    [sleepy] Whatever time you got up, it was clearly the wrong one.
    [sleepy] That long blink told us everything we needed to know.
    [sleepy] We'd offer you a pillow, but the venue said no.
    [sleepy] You look like you've been in a breakout session that never broke out.
    [beaming] Nobody smiles like that at a trade show without a reason. We'd like to know it.
    [beaming] That grin could close a deal from across the hall.
    [beaming] You're having a suspiciously good time. Please continue, under supervision.
    [beaming] With a smile like that, we're just here to keep you topped up.
    [beaming] Your smile arrived about a second before you did.
    [smiling] That's a small smile with big "I found the good stand" energy.
    [smiling] You're smiling politely, which suggests patience. We'll try not to test it.
    [smiling] A friendly face in a hall full of sales pitches deserves something decent.
    [smiling] That half-smile says you know this is silly. Correct.
    [straight-faced] You gave the camera nothing. The camera has decided to respect you.
    [straight-faced] That's the expression of someone reading terms and conditions for fun.
    [straight-faced] You look unimpressed. That's fair. Try it with one {pick}.
    [straight-faced] We couldn't tell if you were judging us. We assumed yes.
    [straight-faced] Total focus. Either you're solving a problem or waiting for this to end.
    [sleepy beaming] Exhausted and cheerful is a rare combination. We'd like to keep both going.
    [flagging smiling] You're tired but still being nice to everyone, and somebody should notice.
    [coffee sleepy straight-faced] You haven't blinked or smiled in a while. We're sending help in a cup.
    [wide-awake beaming] You're awake and happy. Honestly, you could be running this stand.
    [wide-awake straight-faced] Wide awake and completely serious. We've decided not to argue.
    That {item} tells us you came prepared. We've tried to match your standards.
    We were going to overthink it, then that {item} made the decision for us.
    [coffee] The {item} is a strong choice. We'd like your drink to keep up.
    Our AI spotted one {item} and immediately felt underdressed.
    [sleepy] That {item} is doing more work than you are right now.
    [flagging] That {item} is still going strong. Let's get the rest of you there.
    [steady] That {item} says you planned ahead. So does the calm.
    [wide-awake] That {item} and that much energy? You're the main event.
    [beaming] Great {item}, better smile. We're keeping it simple.
    [straight-faced] That {item} has more to say than you do, and we respect the strategy.
    [hoodie] A {item} at a trade show is a statement, and the statement is "I know where the sofa is".
    [hoodie] That {item} says you fix things other people break in meetings.
    [hoodie flagging sleepy] That {item} is basically a blanket with ambitions. We support it.
    [jumper] That {item} looks warm and sensible, so we've picked something to match.
    [jumper] A {item} like that says you knew about the air conditioning.
    [t-shirt] A {item} means you came to get things done, or the cloakroom queue was long.
    [t-shirt] That {item} says relaxed. The trade show will try to change that.
    [shirt] That {item} made an effort today. We thought we should too.
    [shirt] That {item} has sat through at least one keynote without creasing. Impressive.
    [blazer] That {item} has a meeting at three. You have time for this first.
    [blazer] That {item} means business, so here's something for the bit in between.
    [tie] A {item}, at a trade show, on purpose? You've earned this.
    [coffee tie] That {item} says "quarterly results". Loosen up, it's only a drink.
    [coat] You've still got your coat on, so we'll be quick.
    [coat] That {item} suggests a speedy exit. We've picked something you can carry.
    [scarf] That {item} knows how cold an exhibition hall gets.
    [hat] That {item} deserves its own badge.
    [hat] A {item} indoors takes confidence. We've matched it.
    [glasses] Those {item} have seen a lot of slides today. Give them a rest.
    [glasses] Those {item} say you'll actually read the brochure. Wild.
    [headphones] Those {item} are the politest "not right now" in the building.
    [headphones] With {item} like those, you've found the only quiet spot in the hall.
    [lanyard] That lanyard has been scanned more times than a tin of beans.
    [lanyard] Your lanyard says where you work. Your eyes say where you'd rather be.
    [lanyard] We can tell you're official. Officially due a break, that is.
    [lanyard sleepy flagging] The lanyard is the only thing still hanging on. Let's fix that.
    [bag] That {item} is at least sixty percent free pens by now.
    [bag] Carrying all that deserves a reward you can hold in the other hand.
    [phone] Put the phone down for five minutes. The emails will still be wrong later.
    [phone] Your phone is at twelve percent and so, we suspect, are you.
    [cup] You already have a drink. We admire the commitment to a backup.
    [cup] We see you've started without us. Consider this the sequel.
    [morning] It's early, the hall is loud, and somebody is already doing a raffle.
    [morning] You've got a whole day of "quick chats" ahead. Start properly.
    [morning] Mornings like this should come with a warning. Yours comes with one {pick}.
    [morning sleepy] It's far too early to be this polite to strangers.
    [morning wide-awake] This alert before noon? We'd like whatever you had for breakfast.
    [afternoon] Lunch was a sandwich standing up, wasn't it? This one's on us.
    [afternoon] It's the part of the afternoon where the carpet starts to look comfortable.
    [afternoon] Statistically, this is when people start agreeing to webinars. Stay sharp.
    [afternoon flagging sleepy] The post-lunch dip got you. It gets everyone. Here's the way out.
    [evening] You've made it to the end of the day with your dignity and most of your pens.
    [evening] The stands are packing up and you're still here. That deserves something.
    [evening] It's late, you were brilliant, and the train can wait five minutes.
    [crowd] Everyone behind you wants to know what you got. Make it look good.
    [crowd] There's an audience now, so we've picked something with presence.
    [coffee crowd] You've drawn a crowd. We'd suggest signing autographs after the drink.
    [espresso] One small cup, straight to the point. Unlike most of today's presentations.
    [espresso] You don't have time for foam. You have places to be.
    [espresso flagging] A short, sharp nudge should get you to the next hall.
    [double-espresso] One shot would have been polite. This called for two.
    [double-espresso sleepy] This isn't a drink, it's a restart button.
    [double-espresso] For the next three stands, you'll be unstoppable. After that, no promises.
    [americano] Straightforward, no nonsense, lasts the whole meeting. We think you'll get along.
    [americano] It's a long coffee for a long floor plan.
    [americano steady] You're steady. This is steady. Nobody needs to make a fuss.
    [flat-white] Smooth on the surface, a double shot underneath. It seemed like your sort of thing.
    [flat-white] Strong enough for the afternoon, civilised enough for a conversation.
    [flat-white flagging] You need a proper lift, but nobody wants you vibrating.
    [latte] Plenty of milk, no drama. It's the soft landing today has been missing.
    [latte] You've had enough sharp elbows at the buffet. Here's something gentle.
    [latte smiling beaming] An easy-going drink for someone clearly having an easy-going day.
    [cappuccino] It comes with its own hat. That's the sort of optimism today needs.
    [cappuccino] A good froth lifts the spirits, and it's the fanciest thing in this hall.
    [cappuccino beaming] A cheerful cup for a cheerful face. Please mind the foam.
    [cortado] Equal parts coffee and milk, zero parts messing about.
    [cortado straight-faced] Small, serious and well balanced. We feel you'll understand each other.
    [cortado] It's the coffee equivalent of a meeting that ends early.
    [mocha] It's coffee that gave up pretending not to be dessert. Enjoy.
    [mocha] You've been sensible all day. This is the opposite of that.
    [mocha flagging] A bit of chocolate, a bit of coffee, a lot of moral support.
    [iced-latte] Exhibition halls run about four degrees too warm. We've planned accordingly.
    [iced-latte] You look like you'd appreciate something cooler than the demo area.
    [decaf] You're doing fine without the rocket fuel, so here's just the nice part.
    [decaf wide-awake] Adding caffeine to that would be irresponsible.
    [decaf] Same cup, same ritual, and you'll still sleep tonight.
    [green-tea] Today has been loud. This is the opposite.
    [green-tea] A clear head and a calm cup. Someone in this hall should have both.
    [green-tea wide-awake] You're already awake. Let's just keep it graceful.
    [hot-chocolate] No caffeine, no agenda, no follow-up call. Just chocolate.
    [hot-chocolate] Some days need a coffee. This one needs looking after.
    [hot-chocolate sleepy flagging] You could push through, or you could have hot chocolate. Easy.
    [icecream] You've been reasonable all day. Ice cream is the correct response.
    [icecream] It's always the right temperature for {pick} in an overheated hall.
    [icecream] We looked at you, then at {pick}, and it just made sense.
    [icecream flagging sleepy] Coffee helps. Ice cream understands.
    [icecream beaming] You're already smiling. This should finish the job.
    [icecream straight-faced] Very hard to keep that face up with {pick} in hand. We're curious.
    [icecream steady] You seem balanced. Let's test that with a cone.
    [oracle] One photo was all it took to misjudge your entire career.
    [oracle] The oracle sees a corner office, or possibly just a corner.
    [oracle] Your posture says leadership. Our accuracy says nothing at all.
    [oracle] We detected strong potential, using a method with none.
    [oracle] The role comes with a title, a lanyard and no responsibilities.
    [oracle] Decades of science disagree with this result. We printed it anyway.
  `),

  notes: list(`
    [eyes wide-awake] Suspiciously alert
    [eyes wide-awake] Open, both of them
    [eyes wide-awake] Full beam
    [eyes wide-awake] Ready for question time
    [eyes wide-awake] Brighter than the signage
    [eyes steady] Calm and on task
    [eyes steady] Present and correct
    [eyes steady] Quietly paying attention
    [eyes steady] No alarms raised
    [eyes steady] Pleasantly in focus
    [eyes flagging] Open, mostly
    [eyes flagging] Seeking a chair
    [eyes flagging] Seen many slides
    [eyes flagging] On power saving
    [eyes flagging] Drifting towards the exit
    [eyes sleepy] Open on a technicality
    [eyes sleepy] Still loading
    [eyes sleepy] Requesting a snooze
    [eyes sleepy] Mid-blink, for a while
    [eyes sleepy] Filing for leave
    [smile beaming] Visible from hall two
    [smile beaming] Fully deployed
    [smile beaming] Could power the stand
    [smile beaming] Suspiciously genuine
    [smile beaming] No notes. Excellent.
    [smile smiling] Warm, with caution
    [smile smiling] Networking grade
    [smile smiling] Small but sincere
    [smile smiling] Politely amused
    [smile smiling] Knows this is silly
    [smile straight-faced] Pending approval
    [smile straight-faced] Under embargo
    [smile straight-faced] Available on request
    [smile straight-faced] Poker champion
    [smile straight-faced] Saving it for later
    [wearing] {item}, duly noted
    [wearing] {item}, strong choice
    [wearing] {item}, no further questions
    [wearing] {item}, approved by committee
    [wearing hoodie] Peak comfort engineering
    [wearing hoodie] Ready to fix a server
    [wearing jumper] Air-con contingency plan
    [wearing jumper] Cosy, with intent
    [wearing t-shirt] Relaxed, ready for anything
    [wearing t-shirt] Dressed for the long haul
    [wearing shirt] Made an effort. Noticed.
    [wearing shirt] Survived the commute
    [wearing blazer] Has a three o'clock
    [wearing blazer] Pocket full of cards
    [wearing tie] Brave, in this heat
    [wearing tie] Knotted and committed
    [wearing coat] Exit strategy detected
    [wearing coat] Cloakroom avoided
    [wearing scarf] Draught-proofed
    [wearing scarf] Excellent forward planning
    [wearing hat] Deserves its own badge
    [wearing hat] Confidence, indoors
    [wearing glasses] Reading the small print
    [wearing glasses] Seen too many slides
    [wearing headphones] Small-talk shield: up
    [wearing headphones] Politely unavailable
    [wearing lanyard] Worn with honour
    [wearing lanyard] Scanned beyond reason
    [wearing bag] Mostly free pens
    [wearing bag] Leaflets: at capacity
    [wearing phone] Emails being ignored
    [wearing phone] Pretending to text
    [wearing cup] Started without us
    [wearing cup] Backup drink secured
    [moment morning] Too early for jargon
    [moment morning] Booths still optimistic
    [moment morning] Full day ahead
    [moment afternoon] Prime slump hour
    [moment afternoon] Sandwich still settling
    [moment afternoon] Third wind incoming
    [moment evening] Home time, nearly
    [moment evening] Past peak lanyard
    [moment crowd] With witnesses
    [moment] Perfect, as it happens
    [moment] Between two sales pitches
    [moment] Just ahead of the rush
    [moment] Well chosen
  `),

  vibes: list(`
    Quietly heroic
    Main character, briefly
    Calm chaos
    Conference veteran
    Politely defiant
    Badge and bravado
    Professionally curious
    Off-script
    Unexpectedly iconic
    [wide-awake] Fully charged
    [wide-awake] Front-row energy
    [wide-awake] Ahead of the agenda
    [wide-awake] Dangerously prepared
    [steady] Smooth sailing
    [steady] Unbothered
    [steady] Reliable signal
    [steady] Cool, calm, caffeinated-ish
    [flagging] Low battery, high hopes
    [flagging] Second wind pending
    [flagging] Gently fading
    [flagging] One booth left
    [sleepy] Nap adjacent
    [sleepy] Barely buffering
    [sleepy] Duvet nostalgia
    [sleepy] Snooze button energy
    [beaming] Pure sunshine
    [beaming] Morale officer
    [beaming] Contagiously cheerful
    [smiling] Warm and wry
    [smiling] Quiet charm offensive
    [smiling] Pleasantly amused
    [straight-faced] Deadpan deluxe
    [straight-faced] Mysterious, on purpose
    [straight-faced] Strictly business
    [hoodie] Cosy command centre
    [blazer tie] Boardroom chic
    [headphones] Do not disturb
    [lanyard] Officially official
    [morning] Early and upright
    [afternoon] Post-lunch poetry
    [evening] Closing-time glow
    [crowd] Crowd favourite
    [icecream] Sprinkles pending
    [oracle] Destiny, roughly
  `),

  segments: list(`
    Lanyard Loyalist
    Booth-Hopping Optimist
    Networking Nomad
    Tote Bag Resistance
    Free Pen Collector
    Aisle Seat Strategist
    Brochure Minimalist
    Small-Talk Sprinter
    Demo Survivor
    Wi-Fi Password Seeker
    [wide-awake] Front-Row Enthusiast
    [wide-awake] Agenda Completist
    [wide-awake] Early Badge Scanner
    [wide-awake] Question-Time Regular
    [steady] Seasoned Show-Goer
    [steady] Calm Aisle Cruiser
    [steady] One-Bag Professional
    [steady] Sensible Shoes Society
    [flagging] Post-Keynote Survivor
    [flagging] Chair-Seeking Delegate
    [flagging] Third-Hall Wanderer
    [flagging] Second-Wind Hopeful
    [sleepy] Snooze Button Veteran
    [sleepy] Red-Eye Realist
    [sleepy] Horizontal Aspirant
    [sleepy] Dawn Train Delegate
    [beaming] Professional Cheer Unit
    [beaming] Morale Multiplier
    [smiling] Polite Nod Specialist
    [smiling] Friendly Badge Reader
    [straight-faced] Unimpressed Decision-Maker
    [straight-faced] Poker-Faced Procurement
    [hoodie] Stealth Engineer
    [blazer tie] Three O'Clock Meeting
    [headphones] Noise-Cancelling Delegate
    [bag] Overloaded Leaflet Carrier
    [phone] Inbox Avoidance Expert
    [cup] Double-Cup Dabbler
    [morning] Doors-Open Devotee
    [afternoon] Afternoon Achiever
    [evening] Last-Stand Loyalist
    [crowd] Accidental Influencer
    [icecream] Cone-First Thinker
    [oracle] Future Keynote Legend
  `),
};
