# KL Contract

KL Contract is a static GitHub Pages site for a simple, transparent BNB wallet-to-wallet transfer on BNB Smart Chain.

It does not use Solidity, a backend, a database, private keys, or a server-side wallet.

```text
User Wallet
      |
BNB Smart Chain
      |
Fixed Recipient Wallet
```

## Files

- `index.html` - one-page transfer interface
- `style.css` - page styling
- `app.js` - wallet connection, BNB Smart Chain validation, and transfer logic
- `README.md` - setup and deployment notes

## Set the Recipient Address

Before publishing or sending any BNB, open `app.js` and replace the zero-address placeholder:

```js
const RECIPIENT_ADDRESS = "0x0000000000000000000000000000000000000000";
```

Use the fixed recipient wallet address:

```js
const RECIPIENT_ADDRESS = "0xYourRecipientWalletAddress";
```

The recipient address is displayed on the page and cannot be edited by users in the UI. The app refuses to send while the placeholder zero address is still configured.

## Create the GitHub Repository

1. Create a new repository on GitHub, for example `KL_Contract`.
2. Add these files to the repository root:
   - `index.html`
   - `style.css`
   - `app.js`
   - `README.md`
3. Commit and push to GitHub:

```bash
git add index.html style.css app.js README.md
git commit -m "Add KL Contract static BNB transfer page"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/KL_Contract.git
git push -u origin main
```

## Enable GitHub Pages

1. Open the repository on GitHub.
2. Go to **Settings**.
3. Open **Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select the `main` branch and the `/root` folder.
6. Save.

After GitHub publishes the site, open:

```text
https://YOUR_USERNAME.github.io/KL_Contract/
```

## Test Safely

1. Install and unlock a Web3 wallet such as MetaMask, Trust Wallet, or Binance Wallet.
2. Open the GitHub Pages URL.
3. Click **Connect Wallet**.
4. Let the wallet switch to BNB Smart Chain if prompted.
5. Confirm the displayed `From`, fixed `To`, and `Amount`.
6. Start with a very small BNB amount.
7. Approve the transaction only if the wallet confirmation matches the page.
8. Use the displayed BscScan link to inspect the transaction.

## Security Notes

- Never enter a private key, seed phrase, password, or exchange login credential into this site.
- The site never stores or custodies funds.
- The transaction is signed directly by the connected Web3 wallet.
- The transaction created by V1 is a normal BNB transfer with:

```js
{
  to: RECIPIENT_ADDRESS,
  value: enteredAmount
}
```

## Network

V1 targets BNB Smart Chain mainnet:

- Chain ID: `56`
- Hex chain ID: `0x38`
- Currency: `BNB`
- Explorer: `https://bscscan.com`

## V2

If smart-contract functionality is required later, introduce a separate Solidity contract for V2 without changing the V1 direct-transfer model unnecessarily.
