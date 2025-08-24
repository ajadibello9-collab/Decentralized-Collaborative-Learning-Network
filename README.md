# 📚 Decentralized Collaborative Learning Network

Welcome to a revolutionary platform for fostering global education through blockchain! This project empowers learners worldwide to form decentralized study groups, share and verify high-quality educational resources, and earn verifiable micro-credentials—all while incentivizing participation to combat issues like educational inequality, misinformation in online resources, and lack of motivation in self-paced learning. Built on the Stacks blockchain using Clarity smart contracts, it ensures transparency, immutability, and accessibility for underserved communities.

## ✨ Features

🔗 Form and join decentralized study groups without central authorities  
✅ Submit and community-verify educational resources to fight misinformation  
🏆 Earn reward tokens for contributions like resource sharing or group facilitation  
📜 Issue blockchain-based micro-credentials upon completing group milestones  
🌍 Global accessibility with low barriers, ideal for remote or under-resourced learners  
🤝 Reputation system to build trust and highlight top contributors  
🗓 Schedule virtual study sessions with automated reminders  
🚫 Governance mechanisms for community-driven improvements  
💰 Token staking for group funding or premium resource access  

This tweak enhances the original idea by adding incentive layers (tokens and reputation) and portable credentials, making it more impactful for lifelong learning and career advancement in a decentralized economy.

## 🛠 How It Works

The platform leverages 8 Clarity smart contracts to handle various aspects of the ecosystem securely and efficiently. Here's a high-level overview:

### Smart Contracts Overview
1. **GroupRegistry.clar**: Manages creation and listing of study groups, storing details like topic, max members, and prerequisites.
2. **MembershipManager.clar**: Handles user joins, exits, and role assignments (e.g., facilitator, member) with access controls.
3. **ResourceVault.clar**: Allows submission of resource hashes (e.g., links to articles, videos) and metadata like title and description.
4. **VerificationOracle.clar**: Enables community voting on resource quality; approved resources get immutable stamps.
5. **RewardToken.clar**: A fungible token contract for minting and distributing rewards based on contributions.
6. **CredentialIssuer.clar**: Issues non-fungible tokens (NFTs) as micro-credentials upon group completion votes.
7. **ReputationTracker.clar**: Tracks user reputation scores based on verified actions, influencing voting weights.
8. **GovernanceDAO.clar**: Facilitates proposals and voting for platform upgrades using staked tokens.

**For Learners**
- Create or join a group by calling `create-group` or `join-group` in GroupRegistry and MembershipManager.
- Submit a resource hash via ResourceVault (e.g., SHA-256 of a PDF or video link).
- Participate in verification by voting through VerificationOracle—earn tokens if your vote aligns with the majority.
- Complete group milestones to receive a micro-credential NFT from CredentialIssuer.

Boom! You've built skills, earned rewards, and gained a verifiable badge for your portfolio.

**For Facilitators/Contributors**
- Schedule sessions and track attendance using group metadata.
- Propose governance changes via GovernanceDAO, staking tokens for influence.
- Build reputation by consistently providing high-quality resources or leading successful groups.

**For Verifiers/Employers**
- Query ResourceVault and VerificationOracle to confirm resource authenticity.
- Use CredentialIssuer's `verify-credential` to check a learner's achievements instantly.
- Check ReputationTracker for user trustworthiness scores.

That's it! A self-sustaining ecosystem that democratizes education while rewarding active participation.