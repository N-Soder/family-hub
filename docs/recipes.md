# Recipes and meals

Open **Library → Recipes** in the Planner. Recipes, shopping lists and meals are shared across the household. A cook's ingredient ticks and temporary serving adjustments stay on the open recipe page.

## Save or import

- Choose **New recipe**. Paste a public HTTPS recipe URL and choose **Import recipe**, or enter a name, servings, ingredients and steps. Use one ingredient or step per line. Review the draft and choose **Save recipe**. Minutes, source link, family notes and favourite are optional.
- Put the quantity first, for example `1½ cups rice`. Each ingredient keeps its original text, quantity when understood, recognised unit and name. The editor accepts up to 100 ingredient lines of 80 characters each to fit Shopping. Favourites appear first. Edit opens the stored recipe, including the original quantities.
- Import looks for [Recipe data](https://schema.org/Recipe) in JSON-LD. It reads the first matching recipe and keeps the source link. Review servings and units, especially yields like “12 cookies”. If a site blocks requests, builds its recipe in JavaScript, or lacks structured data, paste the text manually.
- Import contacts the website from the server only when requested. It uses public IPv4 HTTPS destinations on the default port, checks redirects, limits reads to 3 MB and sets a 10-second request deadline. It uses no browser cookies, third-party extraction service or AI. No external request is needed for manual entry.

## Find, scale and shop

**I have…** filters by ingredient name. Select suggestions or type a term and tap Add. Selecting lemon and parmesan keeps recipes containing both. A result may still need other ingredients. The normal search also matches recipe titles.

Use **−** and **+** to change the number of servings from 1 to 48. A recipe for four using 400 g of pasta shows 200 g for two. Common fractions and decimal quantities scale. Review ranges, packaged quantities and instructions manually. The method and saved base recipe stay unchanged.

Tick what you already have. The send button shows the remaining count. Choose a destination when there are several grocery lists. Sending uses the displayed scaled amounts, skips matching open items and reopens identical purchased items. Case and repeated whitespace are ignored. Different quantities or wording remain separate. The result links to the list.

## Plan meals

Use **Add to calendar** on a recipe to keep its current serving count. Alternatively choose **Calendar → + Meal**, pick a date, then select a recipe or enter text such as “Leftovers”. Add as many meals as needed to a date. No time or meal category is required.

Home shows meals with the day's events. Calendar shows them in the week and marks them in the month grid. Select a day for details. Tap a linked meal to open the recipe at the planned serving count. Use the meal's **⋯ → Remove meal** to remove just that entry. Deleting a recipe leaves its planned names and shopping items intact. Meals stay in the Planner and do not change external calendars, calendar feed search, the wall, Board or kid view.
