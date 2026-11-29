# Workshop Stock Management System

A full-stack, mobile-friendly inventory and stock management system built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **MongoDB (Mongoose)**. All categories, subcategories, models, stock movements, and store preferences are dynamically stored in MongoDB with zero hardcoded data.

## Features

- **Category → Subcategory → Model Hierarchy**
  - Organize inventory into categories and subcategories managed directly from the **Settings** page.
  - Track each model/size with **Part Number**, **Brand**, **Unit Price (LKR / configurable currency)**, **Current Stock**, and **Reorder Limit (`minStockCount`)**.
- **Stock In / Stock Out & Item History**
  - Dedicated model detail view with **Add Stock** and **Reduce** bottom-sheet modals (Quantity, Date, Note).
  - Prevents over-deduction beyond available stock.
  - Chronological item-level transaction history with **All / In / Out** filters.
- **Live Search & Filtering**
  - Search models in real time by **model/size name**, **part number**, **brand**, or **subcategory** inside any category or from the global **Search** tab.
- **Analysis & Low-Stock Alerts**
  - **Top 10 Fast-Moving Items** ranked by outgoing quantity.
  - **Low-Stock Items** list with item counts and direct restock links.
  - Live **Notification Bell** in the header and immediate **Toast Alerts** when stock drops to or below the reorder limit.
- **Printable Stock Report**
  - Clean **Print** view with Category, Part No., Brand, Model/Size, Price, Stock, and Min Limit.

## Tech Stack

- **Framework:** Next.js (App Router) & React
- **Language:** TypeScript
- **Styling:** Tailwind CSS & Lucide Icons
- **Database:** MongoDB with Mongoose

## Getting Started

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set your MongoDB connection string:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/stock_management?retryWrites=true&w=majority
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`, configure your store name, currency, and categories in **Settings**, and start adding models.
