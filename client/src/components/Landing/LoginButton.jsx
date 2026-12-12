import React from 'react';
import { useNavigate } from 'react-router-dom';

const LoginButton = () => {
  const navigate = useNavigate();

  return (
    <button 
      onClick={() => navigate('/login')}
      className="rounded-md bg-accent px-6 py-3 text-accent-fg font-medium hover:bg-accent transition-colors"
    >
      Log In
    </button>
  );
};

export default LoginButton;
