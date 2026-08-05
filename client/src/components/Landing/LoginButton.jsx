import React from 'react';
import { useNavigate } from 'react-router-dom';

const LoginButton = () => {
  const navigate = useNavigate();

  return (
    <button 
      onClick={() => navigate('/login')}
      className="rounded-md bg-blue-600 px-6 py-3 text-white font-medium hover:bg-blue-700 transition-colors"
    >
      Log In
    </button>
  );
};

export default LoginButton;
