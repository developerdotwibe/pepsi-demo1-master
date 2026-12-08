"use client";

import AccountNavigation from "./AccountNavigation";

interface User {
  id: number;
  username: string;
  email: string;
  name: string;
}

interface UserProfileProps {
  user: User;
  onLogout: () => void;
}

export default function UserProfile({ user, onLogout }: UserProfileProps) {
  return (
    <div className="account-dashboard">
      <AccountNavigation onLogout={onLogout} />

      <div className="account-dashboard-content">
        <h2>Hello {user.username}</h2>

        <p>
          From your account dashboard you can view your recent orders, manage
          your addresses, and edit your password and account details.
        </p>

        <div className="profile-details">
          <div className="profile-field">
            <label>Name</label>
            <p>{user.name}</p>
          </div>

          <div className="profile-field">
            <label>Username</label>
            <p>{user.username}</p>
          </div>

          <div className="profile-field">
            <label>Email Address</label>
            <p>{user.email}</p>
          </div>
        </div>
      </div>
    </div>
  );
}