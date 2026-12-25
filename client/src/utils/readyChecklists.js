// Checklists to start from, for each kind of workplace (docs/checklists.md). They are only words in the app: a company
// has one once it saves it, and can change every step first. `workplace` is an id from levels.js.
export const READY = [
  { workplace: 'CUSTOMER_SITES', name: 'AC service', steps: ['Show the customer what does not work', 'Switch off the power', 'Clean the filters and the coil', 'Clear the drain pipe', 'Check the gas pressure', 'Run it for ten minutes and feel the cooling', 'Clean up the place'] },
  { workplace: 'CUSTOMER_SITES', name: 'Repair visit', steps: ['Ask the customer what is wrong', 'Find the cause', 'Tell the customer the price before starting', 'Do the repair', 'Test it with the customer', 'Take the old parts and the dirt away'] },
  { workplace: 'CUSTOMER_SITES', name: 'Home or office cleaning', steps: ['Dust from top to bottom', 'Clean the kitchen and the sink', 'Clean the toilet and the bathroom', 'Sweep and mop the floors', 'Empty the bins', 'Close the windows and lock up'] },
  { workplace: 'CUSTOMER_SITES', name: 'Fitting at a new place', steps: ['Check that all parts are here', 'Measure and mark', 'Ask the customer to agree with the place', 'Fit it', 'Test that it is firm and works', 'Show the customer how to use it', 'Clean up the place'] },
  { workplace: 'OFFICE', name: 'Design for a client', steps: ['Read the brief again', 'Check the sizes and the brand colours', 'Check the spelling, names and phone numbers', 'Ask one colleague to look at it', 'Export in the formats the client asked for'] },
  { workplace: 'OFFICE', name: 'Monthly report', steps: ['Collect the numbers', 'Compare them with last month', 'Explain what changed a lot', 'Check the totals', 'Send it to the people who need it'] },
  { workplace: 'OFFICE', name: 'New client', steps: ['Save the contact details', 'Agree in writing on the work, price and dates', 'Get the files and logins', 'Tell the team who does what', 'Set the date of the first review'] },
  { workplace: 'OFFICE', name: 'First day of a new person', steps: ['Get the desk and the computer ready', 'Create the accounts', 'Introduce the team', 'Explain hours, leave and who to ask', 'Give the first small task'] },
  { workplace: 'SHOP', name: 'Opening', steps: ['Switch on the lights and the fans', 'Clean the front and the counter', 'Count the cash in the drawer', 'Fill the empty shelves', 'Test the card machine'] },
  { workplace: 'SHOP', name: 'Closing', steps: ['Count the cash and write it down', 'Put food and costly items away', 'Clean the counter and the floor', 'Empty the bins', 'Switch off lights and machines', 'Lock the door and the shutter'] },
  { workplace: 'SHOP', name: 'Goods arrive', steps: ['Count the boxes against the bill', 'Open them and look for damage', 'Check the expiry dates', 'Write down what is missing', 'Put new stock behind the old stock'] },
  { workplace: 'SHOP', name: 'Kitchen cleaning', steps: ['Wash the pans and tools', 'Clean the stove and the hood', 'Wipe all worktops', 'Check the fridge and throw out old food', 'Mop the floor'] },
  { workplace: 'FACTORY', name: 'Machine cleaning', steps: ['Stop the machine and cut the power', 'Remove dust and loose material', 'Wipe the moving parts', 'Oil the marked points', 'Look for loose screws and worn belts', 'Put the covers back and test it'] },
  { workplace: 'FACTORY', name: 'Start of a shift', steps: ['Ask the last shift about problems', 'Put on the safety gear', 'Check that the emergency stop works', 'Check that there is enough material', 'Make one piece and check it'] },
  { workplace: 'FACTORY', name: 'Packing an order', steps: ['Read the order', 'Count the items', 'Look at each one for damage', 'Pack and seal the box', 'Put on the right label', 'Write the order as packed'] },
  { workplace: 'FACTORY', name: 'Loading a truck', steps: ['Check the number plate and the papers', 'Count the boxes', 'Heavy boxes at the bottom', 'Tie the load down', 'Get the signature of the driver'] },
];
